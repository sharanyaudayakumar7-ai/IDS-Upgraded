import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { AttackType, BlockedIpRecord, ThreatSeverity } from '../types';

export const DEFAULT_ALLOWLIST_IPS = ['127.0.0.1', '::1', '10.0.0.5', '192.168.1.1'];

// Track in-flight block requests per IP to prevent race-condition duplicates
const inFlightBlocks = new Set<string>();

export interface BlockIpInput {
  ip: string;
  trigger: 'auto' | 'manual';
  attackType?: AttackType | null;
  severity?: ThreatSeverity | null;
  reason: string;
  alertId?: string;
  allowlist?: string[];
  firewallEndpoint?: string;
}

export interface BlockIpResult {
  status: 'blocked' | 'simulated' | 'already_blocked' | 'allowlisted' | 'failed';
  enforcementMode: 'simulation' | 'firewall';
  enforcementConfirmed: boolean;
  message: string;
  record?: BlockedIpRecord;
}

export interface UnblockIpResult {
  status: 'unblocked' | 'simulated_unblock' | 'failed';
  enforcementMode: 'simulation' | 'firewall';
  message: string;
}

const sanitizeIpDocId = (ip: string) => ip.trim().replace(/[^a-zA-Z0-9_-]/g, '_');

const getConfiguredFirewallEndpoint = (overrideEndpoint?: string): string | null => {
  const envEndpoint = import.meta.env.VITE_FIREWALL_API_URL as string | undefined;
  const endpoint = (overrideEndpoint || envEndpoint || '').trim();
  return endpoint.length > 0 ? endpoint : null;
};

/**
 * Contacts an external firewall enforcement endpoint if configured.
 * If no real firewall endpoint is configured, explicitly returns simulation mode
 * and never reports live network/firewall confirmation.
 */
const enforceFirewallBlock = async (
  ip: string,
  reason: string,
  firewallEndpoint?: string
): Promise<{
  ok: boolean;
  enforcementMode: 'simulation' | 'firewall';
  confirmed: boolean;
  message: string;
}> => {
  const endpoint = getConfiguredFirewallEndpoint(firewallEndpoint);

  if (!endpoint) {
    return {
      ok: true,
      enforcementMode: 'simulation',
      confirmed: false,
      message: 'Simulation Mode: No live firewall configured; block recorded in IDS history only.',
    };
  }

  try {
    const response = await fetch(`${endpoint.replace(/\/+$/, '')}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip, reason }),
    });

    if (!response.ok) {
      return {
        ok: false,
        enforcementMode: 'firewall',
        confirmed: false,
        message: `Firewall rejected block request (HTTP ${response.status}).`,
      };
    }

    const payload = await response.json().catch(() => ({}));
    if (payload?.confirmed !== true && payload?.blocked !== true) {
      return {
        ok: false,
        enforcementMode: 'firewall',
        confirmed: false,
        message: 'Firewall endpoint did not confirm block enforcement.',
      };
    }

    return {
      ok: true,
      enforcementMode: 'firewall',
      confirmed: true,
      message: payload?.message || 'Confirmed blocked by active firewall integration.',
    };
  } catch (err: unknown) {
    return {
      ok: false,
      enforcementMode: 'firewall',
      confirmed: false,
      message: (err instanceof Error ? err.message : undefined) || 'Firewall endpoint unreachable; IP was NOT blocked.',
    };
  }
};

const enforceFirewallUnblock = async (
  ip: string,
  firewallEndpoint?: string
): Promise<{
  ok: boolean;
  enforcementMode: 'simulation' | 'firewall';
  message: string;
}> => {
  const endpoint = getConfiguredFirewallEndpoint(firewallEndpoint);

  if (!endpoint) {
    return {
      ok: true,
      enforcementMode: 'simulation',
      message: 'Simulation Mode: Removed simulated block.',
    };
  }

  try {
    const response = await fetch(`${endpoint.replace(/\/+$/, '')}/unblock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip }),
    });

    if (!response.ok) {
      return {
        ok: false,
        enforcementMode: 'firewall',
        message: `Firewall rejected unblock request (HTTP ${response.status}).`,
      };
    }

    return {
      ok: true,
      enforcementMode: 'firewall',
      message: 'Firewall confirmed IP unblock.',
    };
  } catch (err: unknown) {
    return {
      ok: false,
      enforcementMode: 'firewall',
      message: (err instanceof Error ? err.message : undefined) || 'Failed to contact firewall to unblock IP.',
    };
  }
};

export const isIpAllowlisted = (ip: string, customAllowlist?: string[]): boolean => {
  const normalized = ip.trim();
  const combined = new Set([...DEFAULT_ALLOWLIST_IPS, ...(customAllowlist || []).map((item) => item.trim())]);
  return combined.has(normalized);
};

export const blockIpAddress = async (input: BlockIpInput): Promise<BlockIpResult> => {
  const ip = input.ip.trim();
  if (!ip) {
    return {
      status: 'failed',
      enforcementMode: 'simulation',
      enforcementConfirmed: false,
      message: 'Invalid empty IP address.',
    };
  }

  // 1. Check Allowlist
  if (isIpAllowlisted(ip, input.allowlist)) {
    const message = `Protected by allowlist: ${ip} was not blocked.`;
    if (input.alertId) {
      await updateDoc(doc(db, 'alerts', input.alertId), {
        actionTaken: 'Skipped (Allowlisted)',
        blockStatus: 'allowlisted',
      }).catch((err) => console.error('Failed to update allowlisted alert:', err));
    }
    return {
      status: 'allowlisted',
      enforcementMode: 'simulation',
      enforcementConfirmed: false,
      message,
    };
  }

  // 2. Prevent concurrent duplicate block actions
  if (inFlightBlocks.has(ip)) {
    return {
      status: 'already_blocked',
      enforcementMode: 'simulation',
      enforcementConfirmed: false,
      message: `Duplicate block prevented: ${ip} block is already in progress.`,
    };
  }

  inFlightBlocks.add(ip);
  const docId = sanitizeIpDocId(ip);
  const blockedRef = doc(db, 'blocked_ips', docId);
  const now = Date.now();

  try {
    // 3. Check if IP is already actively blocked in Firestore
    const existingSnap = await getDoc(blockedRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as BlockedIpRecord;
      if (existingData.status === 'active') {
        await updateDoc(blockedRef, {
          lastAttemptAt: now,
          attemptCount: (existingData.attemptCount || 1) + 1,
        });

        if (input.alertId) {
          const prefix = existingData.enforcementConfirmed
            ? 'Blocked IP (Already Active)'
            : 'Simulated Block (Already Active)';
          await updateDoc(doc(db, 'alerts', input.alertId), {
            resolved: true,
            actionTaken: prefix,
            enforcementMode: existingData.enforcementMode,
            blockStatus: existingData.enforcementConfirmed ? 'blocked' : 'simulated',
          }).catch((err) => console.error('Failed to update duplicate alert:', err));
        }

        return {
          status: 'already_blocked',
          enforcementMode: existingData.enforcementMode,
          enforcementConfirmed: existingData.enforcementConfirmed,
          message: `Duplicate block prevented: ${ip} is already actively blocked.`,
          record: existingData,
        };
      }
    }

    // 4. Initiate firewall / simulation enforcement
    const enforcement = await enforceFirewallBlock(ip, input.reason, input.firewallEndpoint);
    if (!enforcement.ok) {
      if (input.alertId) {
        await updateDoc(doc(db, 'alerts', input.alertId), {
          resolved: false,
          actionTaken: `Block Failed: ${enforcement.message}`,
          enforcementMode: enforcement.enforcementMode,
          blockStatus: 'failed',
        }).catch((err) => console.error('Failed to update failed alert:', err));
      }

      return {
        status: 'failed',
        enforcementMode: enforcement.enforcementMode,
        enforcementConfirmed: false,
        message: enforcement.message,
      };
    }

    // 5. Record active block in Firestore blocked_ips history
    const record: BlockedIpRecord = {
      id: docId,
      ip,
      status: 'active',
      trigger: input.trigger,
      enforcementMode: enforcement.enforcementMode,
      enforcementConfirmed: enforcement.confirmed,
      enforcementMessage: enforcement.message,
      attackType: input.attackType ?? null,
      severity: input.severity ?? null,
      reason: input.reason,
      blockedAt: now,
      lastAttemptAt: now,
      attemptCount: 1,
      ...(input.alertId ? { alertId: input.alertId } : {}),
    };

    await setDoc(blockedRef, record);

    // 6. Update alert if linked
    if (input.alertId) {
      const actionLabel = enforcement.confirmed
        ? input.trigger === 'auto'
          ? 'Auto-Blocked IP (Firewall Confirmed)'
          : 'Blocked IP (Firewall Confirmed)'
        : input.trigger === 'auto'
        ? 'Auto-Blocked IP (Simulation Mode)'
        : 'Blocked IP (Simulation Mode)';

      await updateDoc(doc(db, 'alerts', input.alertId), {
        resolved: true,
        actionTaken: actionLabel,
        enforcementMode: enforcement.enforcementMode,
        blockStatus: enforcement.confirmed ? 'blocked' : 'simulated',
      }).catch((err) => console.error('Failed to update alert after block:', err));
    }

    return {
      status: enforcement.confirmed ? 'blocked' : 'simulated',
      enforcementMode: enforcement.enforcementMode,
      enforcementConfirmed: enforcement.confirmed,
      message: enforcement.message,
      record,
    };
  } finally {
    inFlightBlocks.delete(ip);
  }
};

export const unblockIpAddress = async (
  record: BlockedIpRecord,
  unblockedBy: string,
  firewallEndpoint?: string
): Promise<UnblockIpResult> => {
  const enforcement = await enforceFirewallUnblock(record.ip, firewallEndpoint);
  if (!enforcement.ok) {
    return {
      status: 'failed',
      enforcementMode: enforcement.enforcementMode,
      message: enforcement.message,
    };
  }

  const now = Date.now();
  await updateDoc(doc(db, 'blocked_ips', record.id), {
    status: 'unblocked',
    unblockedAt: now,
    unblockedBy,
    enforcementMessage: enforcement.message,
  });

  if (record.alertId) {
    await updateDoc(doc(db, 'alerts', record.alertId), {
      resolved: false,
      actionTaken: 'Unblocked IP',
      blockStatus: 'unblocked',
    }).catch((err) => console.error('Failed to update alert on unblock:', err));
  }

  return {
    status: enforcement.enforcementMode === 'firewall' ? 'unblocked' : 'simulated_unblock',
    enforcementMode: enforcement.enforcementMode,
    message: enforcement.message,
  };
};