import { useEffect, useState, useRef } from 'react';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { TrafficRecord, Alert, BlockedIpRecord } from '../types';
import { processSingleTick, getStreamingSpeed, getBlockSettings } from '../lib/simulation';
import { blockIpAddress, unblockIpAddress } from '../lib/ipBlocker';
import { explainThreat } from '../lib/gemini';
import { Activity, ShieldAlert, Shield, Play, ActivitySquare, AlertTriangle, Crosshair, Ban, RotateCcw, ShieldCheck } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';
import { format } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';
import clsx from 'clsx';

export const Dashboard = () => {
  const { currentUser } = useAuth();
  const [traffic, setTraffic] = useState<TrafficRecord[]>([]);
  const [graphData, setGraphData] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [blockedIps, setBlockedIps] = useState<BlockedIpRecord[]>([]);
  const [blockNotice, setBlockNotice] = useState<{ type: 'info' | 'warning' | 'error'; text: string } | null>(null);
  const [selectedTraffic, setSelectedTraffic] = useState<TrafficRecord | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [isCloudStreaming, setIsCloudStreaming] = useState(false);
  const streamIntervalRef = useRef<number | null>(null);
  const datasetIndexRef = useRef(0);

  useEffect(() => {
    // Listen to latest traffic logs and strictly compute ALL metrics sequentially purely from this SINGLE SOURCE TRUTH
    const q = query(collection(db, 'traffic_logs'), orderBy('timestamp', 'desc'), limit(25));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const trafficData: TrafficRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        trafficData.push({ 
          id: docSnap.id,
          timestamp: data.timestamp,
          sourceIp: data.source_ip,
          destIp: '10.0.0.5',
          protocol: data.protocol,
          bytes: data.packet_size,
          type: data.traffic_type === 'attack' ? 'Attack' : 'Normal',
          attackType: data.attack_type,
          confidenceScore: data.confidence,
          severity: data.severity,
          isFlagged: data.traffic_type === 'attack'
        } as TrafficRecord);
      });
      setTraffic(trafficData.reverse()); // Reverse for chronological order in chart
      
      // Update Graph Array State incrementally mapping docChanges
      setGraphData(prev => {
        let newData = [...prev];
        const addedChanges = snapshot.docChanges().filter(c => c.type === 'added');
        // Sort chronologically ascending to safely plot points sequentially forward
        const sortedAdded = addedChanges.sort((a, b) => a.doc.data().timestamp - b.doc.data().timestamp);
        
        sortedAdded.forEach(change => {
          const docId = change.doc.id;
          const d = change.doc.data();
          if (!newData.find(item => item.id === docId)) {
            newData.push({
              id: docId,
              timestamp: d.timestamp,
              time: format(d.timestamp, 'HH:mm:ss') + `.${d.packet_size}`, // Make key completely unique to prevent X-Axis squash collapse
              displayTime: format(d.timestamp, 'HH:mm:ss'),
              bytes: d.packet_size,
              isAttack: d.traffic_type === 'attack' ? 1 : 0
            });
          }
        });
        
        // Remove oldest if exceeding rolling window limit (e.g., 25 limit mapped)
        if (newData.length > 25) {
          newData = newData.slice(newData.length - 25);
        }
        return newData;
      });
    });

    // Listen to latest alerts
    const alertsQuery = query(collection(db, 'alerts'), orderBy('timestamp', 'desc'), limit(5));
    const alertsUnsubscribe = onSnapshot(alertsQuery, (snapshot) => {
      const alertsData: Alert[] = [];
      snapshot.forEach((docSnap) => {
        alertsData.push({ id: docSnap.id, ...docSnap.data() } as Alert);
      });
      setAlerts(alertsData);
    });

    // Listen to blocked IP history
    const blockedQuery = query(collection(db, 'blocked_ips'), orderBy('blockedAt', 'desc'), limit(25));
    const blockedUnsubscribe = onSnapshot(blockedQuery, (snapshot) => {
      const blockedData: BlockedIpRecord[] = [];
      snapshot.forEach((docSnap) => {
        blockedData.push({ id: docSnap.id, ...docSnap.data() } as BlockedIpRecord);
      });
      setBlockedIps(blockedData);
    });

    return () => {
      unsubscribe();
      alertsUnsubscribe();
      blockedUnsubscribe();
      if (streamIntervalRef.current) {
        window.clearInterval(streamIntervalRef.current);
        streamIntervalRef.current = null;
      }
    };
  }, []);

  const handleStartStream = () => {
    if (streamIntervalRef.current) return;
    setIsCloudStreaming(true);
    
    streamIntervalRef.current = window.setInterval(async () => {
      try {
        console.log(`[Interval Tick] Processing dataset at absolute index: ${datasetIndexRef.current}`);
        const nextIndex = await processSingleTick(datasetIndexRef.current);
        datasetIndexRef.current = nextIndex;
      } catch (err) {
        console.error("Stream interval evaluation error", err);
      }
    }, getStreamingSpeed());
  };

  const handleStopStream = () => {
    setIsCloudStreaming(false);
    if (streamIntervalRef.current) {
      window.clearInterval(streamIntervalRef.current);
      streamIntervalRef.current = null;
    }
  };

  const handleExplain = async (record: TrafficRecord) => {
    setSelectedTraffic(record);
    setExplanation(null);
    setIsExplaining(true);
    try {
      const result = await explainThreat(record);
      setExplanation(result);
    } catch (error) {
      console.error(error);
      setExplanation("Failed to generate explanation.");
    } finally {
      setIsExplaining(false);
    }
  };

  const handleBlockIp = async (alert: Alert) => {
    if (currentUser?.role === 'Viewer') return window.alert("Unauthorized");

    const settings = getBlockSettings();
    try {
      const result = await blockIpAddress({
        ip: alert.sourceIp,
        trigger: 'manual',
        attackType: alert.attackType,
        severity: alert.severity,
        reason: `Manual operator block for ${alert.attackType} (${alert.severity})`,
        alertId: alert.id,
        allowlist: settings.allowlist,
        firewallEndpoint: settings.firewallEndpoint,
      });

      if (result.status === 'allowlisted' || result.status === 'already_blocked') {
        setBlockNotice({ type: 'warning', text: result.message });
      } else if (result.status === 'failed') {
        setBlockNotice({ type: 'error', text: result.message });
      } else {
        setBlockNotice({ type: 'info', text: `${alert.sourceIp}: ${result.message}` });
      }
    } catch (err) {
      console.error(err);
      setBlockNotice({ type: 'error', text: 'Unexpected error while initiating IP block.' });
    }
  };

  const handleUnblockIp = async (record: BlockedIpRecord) => {
    if (currentUser?.role === 'Viewer') return window.alert("Unauthorized");

    const settings = getBlockSettings();
    const actor = currentUser?.email || currentUser?.displayName || 'operator';
    try {
      const result = await unblockIpAddress(record, actor, settings.firewallEndpoint);
      if (result.status === 'failed') {
        setBlockNotice({ type: 'error', text: result.message });
      } else {
        setBlockNotice({ type: 'info', text: `${record.ip}: ${result.message}` });
      }
    } catch (err) {
      console.error(err);
      setBlockNotice({ type: 'error', text: 'Failed to unblock IP address.' });
    }
  };

  const totalTraffic = traffic.length;
  // Compute Dashboard metrics directly from ONE pipeline memory map array!
  const attackCount = traffic.filter(t => t.type === 'Attack').length;
  const normalCount = totalTraffic - attackCount;
  const activeBlockedCount = blockedIps.filter(b => b.status === 'active').length;
  const hasFirewallEndpoint = Boolean(getBlockSettings().firewallEndpoint || import.meta.env.VITE_FIREWALL_API_URL);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Real-Time Intrusion Detection System</h1>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-1.5 text-sm">
            <span className="text-slate-600">Monitoring real-time traffic streams</span>
            <span className="bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded-full font-medium text-xs flex items-center w-fit shadow-2xs">
              Simulation based on NSL-KDD dataset patterns
            </span>
            <span className={clsx(
              "px-2.5 py-0.5 rounded-full font-medium text-xs flex items-center gap-1 w-fit border",
              hasFirewallEndpoint
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-sky-50 text-sky-700 border-sky-200"
            )}>
              <ShieldCheck className="w-3.5 h-3.5" />
              {hasFirewallEndpoint ? 'Auto-Block: Firewall Active' : 'Auto-Block: Simulation Mode'}
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <button
            onClick={isCloudStreaming ? handleStopStream : handleStartStream}
            disabled={currentUser?.role === 'Viewer'}
            title={currentUser?.role === 'Viewer' ? "Viewers cannot control streaming" : ""}
            className={clsx(
              "flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all shadow-sm",
              currentUser?.role === 'Viewer' ? "opacity-50 cursor-not-allowed bg-slate-100 text-slate-400 border border-slate-200" :
              isCloudStreaming
                ? "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 cursor-pointer" 
                : "bg-teal-600 text-white hover:bg-teal-700"
            )}
          >
            {isCloudStreaming ? <Activity className="w-4 h-4 animate-pulse" /> : <Play fill="currentColor" className="w-4 h-4" />}
            {isCloudStreaming ? 'Stop Cloud Stream' : 'Start Cloud Stream'}
          </button>
        </div>
      </div>

      {blockNotice && (
        <div className={clsx(
          "px-4 py-3 rounded-xl border text-sm flex items-center justify-between shadow-2xs",
          blockNotice.type === 'error'
            ? "bg-red-50 border-red-200 text-red-700"
            : blockNotice.type === 'warning'
            ? "bg-amber-50 border-amber-200 text-amber-800"
            : "bg-sky-50 border-sky-200 text-sky-800"
        )}>
          <span>{blockNotice.text}</span>
          <button
            onClick={() => setBlockNotice(null)}
            className="text-xs font-semibold underline ml-4 hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-slate-500">Total Traffic (Recent)</p>
              <h3 className="text-3xl font-bold mt-1 text-slate-900">{totalTraffic}</h3>
            </div>
            <div className="p-3 bg-teal-50 rounded-lg border border-teal-100">
              <ActivitySquare className="w-6 h-6 text-teal-600" />
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-slate-500">Current Threats</p>
              <h3 className="text-3xl font-bold mt-1 text-red-600">{attackCount}</h3>
            </div>
            <div className="p-3 bg-red-50 rounded-lg border border-red-100">
              <ShieldAlert className="w-6 h-6 text-red-600" />
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-slate-500">Normal vs Malicious</p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-3xl font-bold text-emerald-600">{normalCount}</span>
                <span className="text-slate-400">/</span>
                <span className="text-3xl font-bold text-red-600">{attackCount}</span>
              </div>
            </div>
            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100">
              <Shield className="w-6 h-6 text-emerald-600" />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-5 h-5 text-teal-600" /> Live Target Traffic Volume
            </h2>
            <div className="flex gap-4 text-xs font-medium text-slate-500">
               <span className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-teal-600"></div> Traffic Size</span>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {graphData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-400">Waiting for live traffic stream...</div>
              ) : (
                <LineChart data={graphData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="time" tickFormatter={(val) => val ? String(val).split('.')[0] : ''} stroke="#64748b" fontSize={12} tickMargin={10} />
                  <YAxis stroke="#64748b" fontSize={12} tickMargin={10} />
                  <RechartsTooltip 
                    labelFormatter={(val) => val ? `Time: ${String(val).split('.')[0]}` : 'Time: Unknown'}
                    contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    itemStyle={{ color: '#0f172a' }}
                    labelStyle={{ color: '#475569', fontWeight: 600 }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="bytes" 
                    stroke="#0d9488" 
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#0d9488' }}
                    activeDot={{ r: 5, fill: '#0284c7' }} 
                    animationDuration={300}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Alerts Panel */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col h-[400px]">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-4">
            <AlertTriangle className="w-5 h-5 text-red-600" /> Latest Alerts
          </h2>
          <div className="flex-1 overflow-y-auto pr-2 space-y-3 custom-scrollbar">
            {alerts.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-sm">
                No alerts detected.
              </div>
            ) : (
              alerts.map(alert => (
                <div
                  key={alert.id}
                  className={clsx(
                    "p-3 rounded-lg border transition-colors",
                    alert.resolved
                      ? "bg-slate-50 border-slate-200"
                      : alert.severity === 'High' || alert.severity === 'Critical'
                      ? "bg-red-50/70 border-red-200"
                      : "bg-amber-50/60 border-amber-200"
                  )}
                >
                  <div className="flex justify-between items-start mb-2">
                    <span className={clsx("text-xs font-bold px-2 py-0.5 rounded-full border", 
                      alert.severity === 'Critical' ? 'bg-red-100 text-red-700 border-red-300' :
                      alert.severity === 'High' ? 'bg-red-100 text-red-700 border-red-200' :
                      alert.severity === 'Medium' ? 'bg-amber-100 text-amber-800 border-amber-200' :
                      'bg-slate-100 text-slate-700 border-slate-200'
                    )}>
                      {alert.severity} • {alert.attackType}
                    </span>
                    <span className="text-[11px] text-slate-500">{format(alert.timestamp, 'HH:mm:ss')}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-800 font-mono">IP: {alert.sourceIp}</p>
                  
                  {!alert.resolved && alert.blockStatus === 'allowlisted' && (
                    <p className="text-xs text-sky-700 mt-1.5 font-medium">
                      Protected by allowlist (auto-block skipped)
                    </p>
                  )}

                  {!alert.resolved && currentUser?.role !== 'Viewer' && alert.blockStatus !== 'allowlisted' && (
                    <div className="mt-3 flex gap-2">
                      <button 
                        onClick={() => handleBlockIp(alert)}
                        className="text-xs bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded-md font-medium transition-colors shadow-2xs"
                      >
                        Block IP
                      </button>
                    </div>
                  )}
                  {alert.resolved && (
                    <p className={clsx(
                      "text-xs mt-2 flex items-center gap-1 font-medium",
                      alert.enforcementMode === 'firewall' ? "text-emerald-700" : "text-sky-700"
                    )}>
                      <Shield className="w-3.5 h-3.5" /> {alert.actionTaken}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Traffic Table & Details */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col md:flex-row h-auto md:h-96">
        <div className="w-full md:w-1/2 flex flex-col border-b md:border-b-0 md:border-r border-slate-200">
           <div className="p-4 border-b border-slate-200 bg-slate-50">
             <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Crosshair className="w-5 h-5 text-teal-600" /> Recent Traffic Log
             </h2>
           </div>
           <div className="flex-1 overflow-y-auto">
             <table className="w-full text-left text-sm whitespace-nowrap">
               <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                 <tr>
                   <th className="px-4 py-3 font-semibold">Time</th>
                   <th className="px-4 py-3 font-semibold">Source</th>
                   <th className="px-4 py-3 font-semibold">Type</th>
                   <th className="px-4 py-3 font-semibold">Action</th>
                 </tr>
               </thead>
               <tbody className="divide-y divide-slate-100">
                 {traffic.map((record) => (
                   <tr key={record.id} className={clsx("hover:bg-slate-50/90 transition-colors", record.type === 'Attack' ? 'text-red-600 bg-red-50/20' : 'text-slate-700')}>
                     <td className="px-4 py-3 text-slate-500">{format(record.timestamp, 'HH:mm:ss')}</td>
                     <td className="px-4 py-3 font-mono text-slate-800">{record.sourceIp}</td>
                     <td className="px-4 py-3">
                        {record.type === 'Attack' ? (
                          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-50 border border-red-200 text-red-700">{record.attackType}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-700">Normal</span>
                        )}
                     </td>
                     <td className="px-4 py-2">
                        {currentUser?.role !== 'Viewer' && (
                          <button 
                            onClick={() => handleExplain(record)}
                            className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium px-3 py-1.5 rounded-md transition-colors shadow-2xs"
                          >
                            Analyze
                          </button>
                        )}
                     </td>
                   </tr>
                 ))}
               </tbody>
             </table>
           </div>
        </div>

        {/* AI Explanation Panel */}
        <div className="w-full md:w-1/2 bg-white flex flex-col">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
             <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <span className="bg-gradient-to-r from-teal-600 to-sky-600 text-transparent bg-clip-text">Gemini AI Analysis</span>
             </h2>
             <div className="px-2.5 py-1 bg-sky-50 text-sky-700 text-xs font-medium rounded-md border border-sky-200">Vertex AI</div>
          </div>
          <div className="flex-1 p-6 overflow-y-auto">
             {!selectedTraffic ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 text-center">
                  <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4 border border-slate-200">
                     <ActivitySquare className="w-8 h-8 text-slate-400" />
                  </div>
                  <p>Select a traffic record from the log to<br/>generate an AI-powered threat analysis.</p>
                </div>
             ) : isExplaining ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-600">
                  <div className="w-10 h-10 border-4 border-teal-200 border-t-teal-600 rounded-full animate-spin mb-4"></div>
                  <p className="animate-pulse">Analyzing vector signatures and patterns...</p>
                </div>
             ) : explanation ? (
                <div className="prose prose-slate prose-sm max-w-none text-slate-700">
                  {explanation.split('\n').map((line, i) => {
                    if (line.startsWith('**') && line.endsWith('**')) {
                      return <strong key={i} className="block mt-4 mb-2 text-slate-900 text-base">{line.replace(/\*\*/g, '')}</strong>;
                    } else if (line.startsWith('- **')) {
                      const match = line.match(/- \*\*([^*]+)\*\*(.+)/);
                      if (match) {
                        return <li key={i}><strong className="text-slate-900">{match[1]}</strong>{match[2]}</li>;
                      }
                    }
                    return <p key={i} className={line === '' ? 'mt-2' : ''}>{line}</p>;
                  })}
                </div>
             ) : null}
          </div>
        </div>
      </div>

      {/* Blocked IP History & Manual Unblock */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Ban className="w-5 h-5 text-red-600" />
            <h2 className="text-lg font-bold text-slate-900">Blocked IP History</h2>
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-red-50 text-red-700 border border-red-200">
              {activeBlockedCount} Active
            </span>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {hasFirewallEndpoint
              ? 'Enforcement Mode: Live Firewall API'
              : 'Simulation Mode: No live firewall configured — blocks are simulated in IDS history'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Source IP</th>
                <th className="px-4 py-3 font-semibold">Trigger</th>
                <th className="px-4 py-3 font-semibold">Threat</th>
                <th className="px-4 py-3 font-semibold">Enforcement Status</th>
                <th className="px-4 py-3 font-semibold">Last Blocked</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {blockedIps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No IPs have been blocked yet. Qualifying threats will appear here automatically.
                  </td>
                </tr>
              ) : (
                blockedIps.map((record) => (
                  <tr key={record.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-slate-900">{record.ip}</td>
                    <td className="px-4 py-3">
                      <span className={clsx(
                        "px-2 py-0.5 rounded-full text-xs font-medium border",
                        record.trigger === 'auto'
                          ? "bg-sky-50 text-sky-700 border-sky-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      )}>
                        {record.trigger === 'auto' ? 'Auto-Blocked' : 'Manual'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {record.attackType ? (
                        <span>
                          {record.attackType}{' '}
                          <span className={clsx(
                            "text-xs font-semibold",
                            record.severity === 'Critical' || record.severity === 'High' ? "text-red-600" : "text-amber-600"
                          )}>
                            ({record.severity})
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {record.status === 'active' ? (
                        <div className="flex items-center gap-2">
                          <span className={clsx(
                            "px-2 py-0.5 rounded-full text-xs font-semibold border",
                            record.enforcementConfirmed
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          )}>
                            {record.enforcementConfirmed ? 'Firewall Confirmed' : 'Simulated Block (Simulation Mode)'}
                          </span>
                          {record.attemptCount > 1 && (
                            <span className="text-[11px] text-slate-500" title="Duplicate block attempts prevented">
                              ({record.attemptCount}x detected)
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          Unblocked
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {format(record.lastAttemptAt || record.blockedAt, 'yyyy-MM-dd HH:mm:ss')}
                    </td>
                    <td className="px-4 py-3">
                      {record.status === 'active' ? (
                        currentUser?.role !== 'Viewer' ? (
                          <button
                            onClick={() => handleUnblockIp(record)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-md transition-colors shadow-2xs"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-teal-600" /> Unblock
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Read-only</span>
                        )
                      ) : (
                        <span className="text-xs text-slate-400">
                          {record.unblockedAt ? `Unblocked ${format(record.unblockedAt, 'HH:mm:ss')}` : 'Unblocked'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};