import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Save, Sliders, Shield, Zap, ShieldCheck } from 'lucide-react';
import { DEFAULT_ALLOWLIST_IPS } from '../lib/ipBlocker';

interface SystemConfig {
  attack_sensitivity: number;
  dos_threshold: number;
  probe_threshold: number;
  r2l_threshold: number;
  u2r_threshold: number;
  streaming_speed: number;
  auto_block_enabled: boolean;
  allowlist_ips: string[];
  firewall_endpoint?: string;
}

const DEFAULT_CONFIG: SystemConfig = {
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

export const Settings = () => {
  const [config, setConfig] = useState<SystemConfig>(DEFAULT_CONFIG);
  const [allowlistText, setAllowlistText] = useState<string>(DEFAULT_ALLOWLIST_IPS.join(', '));
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const docRef = doc(db, 'system_config', 'global_settings');
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const merged = { ...DEFAULT_CONFIG, ...snap.data() } as SystemConfig;
          setConfig(merged);
          setAllowlistText((merged.allowlist_ips || DEFAULT_ALLOWLIST_IPS).join(', '));
        } else {
          await setDoc(docRef, DEFAULT_CONFIG);
        }
      } catch (err) {
        console.error("Failed to fetch settings", err);
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const parsedAllowlist = allowlistText
        .split(',')
        .map((ip) => ip.trim())
        .filter((ip) => ip.length > 0);
      const updatedConfig: SystemConfig = {
        ...config,
        allowlist_ips: parsedAllowlist.length > 0 ? parsedAllowlist : [...DEFAULT_ALLOWLIST_IPS],
      };
      setConfig(updatedConfig);
      const docRef = doc(db, 'system_config', 'global_settings');
      await setDoc(docRef, updatedConfig, { merge: true });
      window.alert("Settings saved successfully!");
    } catch (err) {
      console.error(err);
      window.alert("Failed to save settings.");
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Settings</h1>
          <p className="text-slate-500 text-sm">Configure real-time detection parameters, auto-blocking, and simulation limits.</p>
        </div>
        
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-lg font-medium transition-colors shadow-sm disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Section 1: Detection Sensitivity */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-6">
            <Sliders className="w-5 h-5 text-teal-600" /> Detection Sensitivity
          </h2>
          
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-slate-700">Attack Detection Sensitivity</label>
                <span className="text-sm font-bold text-teal-600">{config.attack_sensitivity}</span>
              </div>
              <input 
                type="range" 
                min="1" 
                max="100" 
                value={config.attack_sensitivity}
                onChange={(e) => setConfig({...config, attack_sensitivity: parseInt(e.target.value)})}
                className="w-full accent-teal-600"
              />
              <p className="text-xs text-slate-500 mt-2">
                Adjusts the strictness of the ML classification overrides.
              </p>
            </div>
          </div>
        </div>

        {/* Section 3: Streaming Control */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-6">
            <Zap className="w-5 h-5 text-sky-600" /> Streaming Control
          </h2>
          
          <div className="space-y-4">
            <label className="text-sm font-medium text-slate-700 block mb-2">Simulation Rendering Speed</label>
            <select 
              value={config.streaming_speed}
              onChange={(e) => setConfig({...config, streaming_speed: parseInt(e.target.value)})}
              className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-4 py-3 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
            >
              <option value={2000}>Slow (2000 ms)</option>
              <option value={1500}>Normal (1500 ms)</option>
              <option value={1000}>Fast (1000 ms)</option>
            </select>
            <p className="text-xs text-slate-500 mt-2">
              Changes apply to the active cloud stream delay between pipeline ticks.
            </p>
          </div>
        </div>

        {/* Section 2: Attack Thresholds */}
        <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-6">
            <Shield className="w-5 h-5 text-red-600" /> Attack Thresholds
          </h2>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-2">DoS Packet Size Threshold (Bytes)</label>
              <input 
                type="number" 
                value={config.dos_threshold}
                onChange={(e) => setConfig({...config, dos_threshold: parseInt(e.target.value) || 0})}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-4 py-2 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-2">Probe Request Frequency Threshold</label>
              <input 
                type="number" 
                value={config.probe_threshold}
                onChange={(e) => setConfig({...config, probe_threshold: parseInt(e.target.value) || 0})}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-4 py-2 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-2">R2L Attempt Threshold</label>
              <input 
                type="number" 
                value={config.r2l_threshold}
                onChange={(e) => setConfig({...config, r2l_threshold: parseInt(e.target.value) || 0})}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-4 py-2 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            
            <div>
              <label className="text-sm font-medium text-slate-700 block mb-2">U2R Privilege Escalation Threshold</label>
              <input 
                type="number" 
                value={config.u2r_threshold}
                onChange={(e) => setConfig({...config, u2r_threshold: parseInt(e.target.value) || 0})}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-4 py-2 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
          </div>
        </div>

        {/* Section 4: Automatic IP Blocking & Allowlist */}
        <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-6">
            <ShieldCheck className="w-5 h-5 text-teal-600" /> Automatic IP Blocking & Allowlist
          </h2>

          <div className="space-y-5">
            <label className="flex items-center justify-between p-4 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <span className="text-sm font-semibold text-slate-900 block">Enable Automatic IP Blocking</span>
                <span className="text-xs text-slate-500">
                  Automatically block qualifying High/Critical malicious source IPs when detected by the IDS engine.
                </span>
              </div>
              <input
                type="checkbox"
                checked={config.auto_block_enabled}
                onChange={(e) => setConfig({ ...config, auto_block_enabled: e.target.checked })}
                className="h-5 w-5 accent-teal-600 rounded"
              />
            </label>

            <div>
              <label className="text-sm font-medium text-slate-700 block mb-2">
                Protected Allowlist IPs (comma-separated)
              </label>
              <input
                type="text"
                value={allowlistText}
                onChange={(e) => setAllowlistText(e.target.value)}
                placeholder="127.0.0.1, ::1, 10.0.0.5, 192.168.1.1"
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-4 py-2 font-mono text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
              <p className="text-xs text-slate-500 mt-1.5">
                IPs on this list are protected from automatic and manual blocking.
              </p>
            </div>

            <div>
              <label className="text-sm font-medium text-slate-700 block mb-2">
                Firewall Enforcement API Endpoint (Optional)
              </label>
              <input
                type="text"
                value={config.firewall_endpoint || ''}
                onChange={(e) => setConfig({ ...config, firewall_endpoint: e.target.value })}
                placeholder="Leave blank for Simulation Mode (e.g., https://firewall.internal/api)"
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-4 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
              <p className="text-xs text-slate-500 mt-1.5">
                When left blank, blocking actions explicitly report Simulation Mode instead of live firewall enforcement.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};