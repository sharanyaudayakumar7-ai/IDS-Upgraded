import { useEffect, useState } from 'react';
import { collection, query, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { TrafficRecord } from '../types';
import { Download, Filter, FileText } from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '../contexts/AuthContext';

export const Reports = () => {
  const [logs, setLogs] = useState<TrafficRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterType, setFilterType] = useState<string>('All');
  const [filterSeverity, setFilterSeverity] = useState<string>('All');
  const { currentUser } = useAuth();

  useEffect(() => {
    setLoading(true);
    const q = query(
      collection(db, 'traffic_logs'), 
      orderBy('timestamp', 'desc'), 
      limit(1000)
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data: TrafficRecord[] = [];
      snapshot.forEach(doc => {
        const d = doc.data();
        data.push({ 
          id: doc.id,
          timestamp: d.timestamp,
          sourceIp: d.source_ip,
          destIp: '10.0.0.5',
          protocol: d.protocol,
          bytes: d.packet_size,
          type: d.traffic_type === 'attack' ? 'Attack' : 'Normal',
          attackType: d.attack_type,
          confidenceScore: d.confidence,
          severity: d.severity,
          isFlagged: d.traffic_type === 'attack'
        } as TrafficRecord);
      });
      setLogs(data);
      setLoading(false);
    }, (err) => {
      console.error(err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const filteredLogs = logs.filter(log => {
    if (filterType !== 'All' && log.attackType !== filterType) return false;
    if (filterSeverity !== 'All' && log.severity !== filterSeverity) return false;
    // Hide normal traffic if filtering by attack or severity
    if ((filterType !== 'All' || filterSeverity !== 'All') && log.type === 'Normal') return false;
    return true;
  });

  const downloadCSV = () => {
    const headers = ['Timestamp', 'Source IP', 'Dest IP', 'Protocol', 'Bytes', 'Type', 'Attack', 'Severity', 'Confidence'];
    const rows = filteredLogs.map(log => [
      format(log.timestamp, 'yyyy-MM-dd HH:mm:ss'),
      log.sourceIp,
      log.destIp,
      log.protocol,
      log.bytes,
      log.type,
      log.attackType || 'None',
      log.severity || 'None',
      log.confidenceScore || 0
    ]);
    
    const csvContent = "data:text/csv;charset=utf-8," 
      + headers.join(',') + '\n' 
      + rows.map(e => e.join(',')).join('\n');
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `ids_report_${format(new Date(), 'yyyyMMdd')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Historical Reports & Logs</h1>
          <p className="text-slate-500 text-sm">Review past traffic, filter attacks, and export data.</p>
        </div>
        
        {currentUser?.role !== 'Viewer' && (
          <button
            onClick={downloadCSV}
            className="flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-700 px-4 py-2 rounded-lg font-medium transition-colors border border-slate-300 shadow-xs"
          >
            <Download className="w-4 h-4 text-teal-600" /> Export CSV
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-4 items-center shadow-xs">
        <div className="flex items-center gap-2 text-slate-600 font-medium whitespace-nowrap">
          <Filter className="w-5 h-5 text-teal-600" /> Filters:
        </div>
        <select 
          value={filterType} 
          onChange={(e) => setFilterType(e.target.value)}
          className="bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 w-full md:w-auto"
        >
          <option value="All">All Attack Types</option>
          <option value="DoS">DoS</option>
          <option value="Probe">Probe</option>
          <option value="R2L">R2L</option>
          <option value="U2R">U2R</option>
        </select>
        
        <select 
          value={filterSeverity} 
          onChange={(e) => setFilterSeverity(e.target.value)}
          className="bg-slate-50 border border-slate-300 text-slate-900 rounded-lg px-3 py-2 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 w-full md:w-auto"
        >
          <option value="All">All Severities</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
          <option value="Critical">Critical</option>
        </select>
        
        <div className="md:ml-auto">
          <span className="text-sm text-slate-500">Showing {filteredLogs.length} records</span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-6 py-4 font-semibold">Timestamp</th>
                <th className="px-6 py-4 font-semibold">Source IP</th>
                <th className="px-6 py-4 font-semibold">Protocol</th>
                <th className="px-6 py-4 font-semibold">Size (Bytes)</th>
                <th className="px-6 py-4 font-semibold">Status / Type</th>
                <th className="px-6 py-4 font-semibold">Severity / Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                     <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600 mb-2"></div>
                     <p>Loading historical data...</p>
                  </td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center">
                      <FileText className="w-10 h-10 mb-2 text-slate-300" />
                      No records found matching filters.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4 text-slate-600">{format(log.timestamp, 'yyyy-MM-dd HH:mm:ss')}</td>
                    <td className="px-6 py-4 font-mono text-slate-800">{log.sourceIp}</td>
                    <td className="px-6 py-4 text-slate-600">{log.protocol}</td>
                    <td className="px-6 py-4 text-slate-600">{log.bytes}</td>
                    <td className="px-6 py-4">
                      {log.type === 'Attack' ? (
                        <div className="flex flex-col">
                          <span className="text-red-600 font-semibold">Attack</span>
                          <span className="text-xs text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded w-fit mt-1">{log.attackType}</span>
                        </div>
                      ) : (
                        <span className="text-emerald-600 font-medium">Normal</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      {log.type === 'Attack' ? (
                        <div className="flex flex-col">
                          <span className={`font-semibold ${
                            log.severity === 'Critical' ? 'text-red-700' :
                            log.severity === 'High' ? 'text-red-600' : 
                            log.severity === 'Medium' ? 'text-amber-600' : 'text-slate-600'
                          }`}>{log.severity} Threat</span>
                          <span className="text-xs text-slate-500 mt-1">{log.confidenceScore}% confidence</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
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