import { collection, addDoc, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import dataset from '../data/dataset.json';
import { AttackType, ThreatSeverity } from '../types';
import { blockIpAddress, DEFAULT_ALLOWLIST_IPS } from './ipBlocker';

let streamCounter = 0;
let attackCycle = 0;

let systemConfig = {
  attack_sensitivity: 50,
  dos_threshold: 1000,
  probe_threshold: 3,
  r2l_threshold: 2,
  u2r_threshold: 1,
  streaming_speed: 1500,
  auto_block_enabled: true,
  allowlist_ips: [...DEFAULT_ALLOWLIST_IPS],
  firewall_endpoint: '',
};

// Listen to admin settings in real-time
onSnapshot(doc(db, 'system_config', 'global_settings'), (snap) => {
  if (snap.exists()) {
    systemConfig = { ...systemConfig, ...snap.data() };
  }
});

export const getStreamingSpeed = () => systemConfig.streaming_speed;
export const getBlockSettings = () => ({
  autoBlockEnabled: systemConfig.auto_block_enabled ?? true,
  allowlist: Array.isArray(systemConfig.allowlist_ips) ? systemConfig.allowlist_ips : DEFAULT_ALLOWLIST_IPS,
  firewallEndpoint: systemConfig.firewall_endpoint || '',
});


const ATTACK_TYPES: AttackType[] = ['DoS', 'Probe', 'R2L', 'U2R'];

// Track history for rate-based rules
const ipRequestHistory: Record<string, number[]> = {};
const ftpSshHistory: Record<string, number[]> = {};

// Clean up history older than 10 seconds to avoid memory leaks
const cleanupHistory = (history: Record<string, number[]>, now: number) => {
  for (const ip in history) {
    history[ip] = history[ip].filter(t => now - t < 10000);
    if (history[ip].length === 0) delete history[ip];
  }
};

export const processSingleTick = async (currentIndex: number): Promise<number> => {
    if (currentIndex >= dataset.length) {
      // Loop dataset for continuous demo
      currentIndex = 0;
    }
    
    streamCounter++;
    
    // Enforce 70% Normal / 30% Attack ratio per 10 records
    const isAttackRequired = (streamCounter % 10 === 8) || (streamCounter % 10 === 9) || (streamCounter % 10 === 0);
    
    let rawRecord = { ...dataset[currentIndex] };
    let nextIndex = currentIndex + 1;
    const now = Date.now();
    
    cleanupHistory(ipRequestHistory, now);
    cleanupHistory(ftpSshHistory, now);
    
    // --- FORCE ENFORCEMENT OF RULE-BASED ML OVERRIDES ---
    if (isAttackRequired) {
      const requiredAttack = ATTACK_TYPES[attackCycle];
      attackCycle = (attackCycle + 1) % ATTACK_TYPES.length;
      
      if (requiredAttack === 'DoS') {
        rawRecord.protocol = 'ICMP';
        rawRecord.packet_size = Math.floor(Math.random() * 4000) + systemConfig.dos_threshold + 500;
      } else if (requiredAttack === 'Probe') {
        rawRecord.source_ip = '10.9.8.7';
        // Spoof history using probe threshold dynamically
        ipRequestHistory['10.9.8.7'] = Array(systemConfig.probe_threshold).fill(0).map((_, i) => now - (i * 1000));
      } else if (requiredAttack === 'R2L') {
        rawRecord.protocol = 'FTP';
        rawRecord.port = 21;
        rawRecord.source_ip = '192.168.1.50';
        ftpSshHistory['192.168.1.50'] = Array(systemConfig.r2l_threshold).fill(0).map((_, i) => now - (i * 1000));
      } else if (requiredAttack === 'U2R') {
        (rawRecord as any).escalation = true;
      }
    } else {
      // Protect normal records from accidental rule triggers
      if (rawRecord.protocol === 'ICMP' && rawRecord.packet_size > systemConfig.dos_threshold) {
        rawRecord.packet_size = Math.floor(Math.random() * 500) + 100;
      }
      if ((rawRecord as any).escalation) (rawRecord as any).escalation = false;
      // Randomize IP slightly to prevent Probe/R2L rate triggers accidentally
      rawRecord.source_ip = `192.168.1.${Math.floor(Math.random() * 200) + 10}`;
    }
    
    // Track generic IP requests for Probe
    if (!ipRequestHistory[rawRecord.source_ip]) ipRequestHistory[rawRecord.source_ip] = [];
    ipRequestHistory[rawRecord.source_ip].push(now);
    
    // Track FTP/SSH requests for R2L
    const isFtpOrSsh = rawRecord.protocol === 'FTP' || rawRecord.port === 21 || rawRecord.port === 22;
    if (isFtpOrSsh) {
      if (!ftpSshHistory[rawRecord.source_ip]) ftpSshHistory[rawRecord.source_ip] = [];
      ftpSshHistory[rawRecord.source_ip].push(now);
    }
    
    // --- RULE-BASED ML LOGIC USING DYNAMIC CONFIG THRESHOLDS ---
    let attackType: AttackType | null = null;
    
    if (rawRecord.protocol === 'ICMP' && rawRecord.packet_size > systemConfig.dos_threshold) {
      attackType = 'DoS';
    } else if (ipRequestHistory[rawRecord.source_ip].length > systemConfig.probe_threshold) {
      attackType = 'Probe';
    } else if (isFtpOrSsh && ftpSshHistory[rawRecord.source_ip].length > systemConfig.r2l_threshold) {
      attackType = 'R2L';
    } else if ((rawRecord as any).escalation === true) {
      attackType = 'U2R';
    }
    
    const traffic_type = attackType ? 'attack' : 'normal';
    
    // --- ENRICHMENT LAYER ---
    let severity: ThreatSeverity | null = null;
    let confidence = 0;
    
    if (traffic_type === 'attack') {
      if (attackType === 'DoS') severity = 'High';
      else if (attackType === 'Probe') severity = 'Medium';
      else if (attackType === 'R2L') severity = 'High';
      else if (attackType === 'U2R') severity = 'Critical';
      
      const boundedConf = 0.70 + ((rawRecord.packet_size % 30) / 100);
      confidence = Math.floor(Math.min(0.99, boundedConf) * 100);
    } else {
      severity = 'Low';
      const boundedConf = (rawRecord.packet_size % 31) / 100;
      confidence = Math.floor(Math.min(0.30, boundedConf) * 100);
    }
    
    const trafficRecord = {
      timestamp: now,
      source_ip: rawRecord.source_ip,
      protocol: rawRecord.protocol,
      packet_size: rawRecord.packet_size,
      traffic_type,
      attack_type: attackType || null,
      confidence,
      severity
    };

    try {
      const docRef = await addDoc(collection(db, 'traffic_logs'), trafficRecord);
      
      // Alerts trigger ONLY for attack entries
      if (traffic_type === 'attack') {
        const alertRef = await addDoc(collection(db, 'alerts'), {
          trafficId: docRef.id,
          timestamp: now,
          attackType: attackType,
          severity: severity,
          sourceIp: trafficRecord.source_ip,
          resolved: false,
        });

        // Automatically initiate IP blocking for qualifying High/Critical threats
        const isQualifyingThreat =
          (systemConfig.auto_block_enabled ?? true) &&
          (severity === 'High' || severity === 'Critical');

        if (isQualifyingThreat) {
          const blockResult = await blockIpAddress({
            ip: trafficRecord.source_ip,
            trigger: 'auto',
            attackType,
            severity,
            reason: `Auto-mitigation for ${attackType} (${severity}, ${confidence}% confidence)`,
            alertId: alertRef.id,
            allowlist: Array.isArray(systemConfig.allowlist_ips)
              ? systemConfig.allowlist_ips
              : DEFAULT_ALLOWLIST_IPS,
            firewallEndpoint: systemConfig.firewall_endpoint || '',
          });
          console.log(`[Auto-Block] ${trafficRecord.source_ip} -> ${blockResult.status}: ${blockResult.message}`);
        }
      }
      console.log(`Streamed Data Tick [Index: ${currentIndex}] inserted safely.`);
    } catch (err) {
      console.error("Stream insertion error:", err);
    }
    
    return nextIndex;
};