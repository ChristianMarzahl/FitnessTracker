import React, { useState, useEffect, useMemo } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar 
} from 'recharts';
import { 
  Plus, History, BarChart2, Calendar, Settings, Trash2, TrendingUp, 
  Award, ChevronLeft, ChevronRight, Cloud, CloudOff, Save, RefreshCw, Smartphone
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getFirestore, collection, doc, setDoc, onSnapshot, 
  query, deleteDoc 
} from 'firebase/firestore';
import { 
  getAuth, onAuthStateChanged, signInAnonymously, signInWithCustomToken 
} from 'firebase/auth';

// --- Firebase Configuration & Initialization ---
const firebaseConfig = {
  apiKey: "AIzaSyBMeIzNIsT8q9TFmbu_Iwvp0u6smg1YkWo",
  authDomain: "fitnesstracker-cea32.firebaseapp.com",
  projectId: "fitnesstracker-cea32",
  storageBucket: "fitnesstracker-cea32.firebasestorage.app",
  messagingSenderId: "968249829197",
  appId: "1:968249829197:web:4cb75f1c91cb26383ff904",
  measurementId: "G-8FTTMKFK1K"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'fitnesstracker-cea32';

const App = () => {
  const [logs, setLogs] = useState([]);
  const [user, setUser] = useState(null);
  const [isCloudEnabled, setIsCloudEnabled] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [inputCount, setInputCount] = useState(10);
  const [isLoading, setIsLoading] = useState(true);

  const generateSyncId = () => Math.random().toString(36).substring(2, 10).toUpperCase();
  const [syncId, setSyncId] = useState(() => {
    return localStorage.getItem('pullup_sync_id') || generateSyncId();
  });
  const [inputSyncId, setInputSyncId] = useState('');

  const [exercises, setExercises] = useState(() => {
    return JSON.parse(localStorage.getItem('tracker_exercises')) || ['Pull-ups', 'Push-ups'];
  });
  const [activeExercise, setActiveExercise] = useState(exercises[0] || 'Pull-ups');
  const [newExercise, setNewExercise] = useState('');

  // --- Auth Logic ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        await signInAnonymously(auth);
      } catch (err) {
        console.error("Auth error:", err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // --- Data Sync Logic ---
  useEffect(() => {
    if (!user) return;

    // Check if the user has opted into cloud sync via a local storage flag
    const savedSyncPref = localStorage.getItem('pullup_cloud_sync') === 'true';
    setIsCloudEnabled(savedSyncPref);

    // Speichere Sync ID lokal
    localStorage.setItem('pullup_sync_id', syncId);

    if (savedSyncPref) {
      // Benutze einen Public-Pfad mit der Sync-ID als Collection-Namen für Cross-Device Sync
      const q = query(collection(db, 'artifacts', appId, 'public', 'data', `sync_${syncId}`));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        // Sort by timestamp descending
        setLogs(data.sort((a, b) => b.timestamp - a.timestamp));
      }, (err) => console.error("Firestore error:", err));
      return () => unsubscribe();
    } else {
      // Local fallback
      const localData = JSON.parse(localStorage.getItem('pullup_logs') || '[]');
      setLogs(localData.sort((a, b) => b.timestamp - a.timestamp));
    }
  }, [user, isCloudEnabled, syncId]);

  useEffect(() => {
    localStorage.setItem('tracker_exercises', JSON.stringify(exercises));
  }, [exercises]);

  // --- Actions ---
  const addLog = async () => {
    if (inputCount <= 0) return;
    
    const newLog = {
      count: parseInt(inputCount),
      exercise: activeExercise,
      timestamp: Date.now(),
      dateStr: new Date().toISOString().split('T')[0]
    };

    if (isCloudEnabled && user) {
      const docId = crypto.randomUUID();
      // Use the strict public path with Sync-ID for cross-device synchronization
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', `sync_${syncId}`, docId), newLog);
    } else {
      const updated = [ { ...newLog, id: crypto.randomUUID() }, ...logs];
      setLogs(updated);
      localStorage.setItem('pullup_logs', JSON.stringify(updated));
    }
  };

  const deleteLog = async (id) => {
    if (isCloudEnabled && user) {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', `sync_${syncId}`, id));
    } else {
      const updated = logs.filter(log => log.id !== id);
      setLogs(updated);
      localStorage.setItem('pullup_logs', JSON.stringify(updated));
    }
  };

  const toggleCloudSync = () => {
    const newVal = !isCloudEnabled;
    setIsCloudEnabled(newVal);
    localStorage.setItem('pullup_cloud_sync', newVal.toString());
    
    // If turning on, we might want to "upload" local data
    if (newVal && logs.length > 0 && user) {
      const uploadPromises = logs
        .filter(log => !log.remote)
        .map(log => 
          setDoc(doc(db, 'artifacts', appId, 'public', 'data', `sync_${syncId}`, log.id || crypto.randomUUID()), {
            ...log,
            remote: true
          })
        );
      
      Promise.all(uploadPromises).catch(err => console.error("Initial cloud sync failed:", err));
    }
  };

  const linkDevice = () => {
    if (inputSyncId.trim().length > 3) {
      setSyncId(inputSyncId.trim().toUpperCase());
      setInputSyncId('');
      setIsCloudEnabled(true);
      localStorage.setItem('pullup_cloud_sync', 'true');
    }
  };

  // --- Statistics Calculation ---
  const stats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(now.getDate() - 7);
    
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(now.getMonth() - 1);

    const exerciseLogs = logs.filter(l => l.exercise === activeExercise || (!l.exercise && activeExercise === 'Pull-ups'));

    const todayLogs = exerciseLogs.filter(l => l.dateStr === todayStr);
    const todayTotal = todayLogs.reduce((sum, l) => sum + l.count, 0);
    const todaySets = todayLogs.length;

    const weekTotal = exerciseLogs
      .filter(l => l.timestamp >= oneWeekAgo.getTime())
      .reduce((sum, l) => sum + l.count, 0);

    const monthTotal = exerciseLogs
      .filter(l => l.timestamp >= oneMonthAgo.getTime())
      .reduce((sum, l) => sum + l.count, 0);

    // Grouping for Chart (Last 7 days)
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const ds = d.toISOString().split('T')[0];
      const count = exerciseLogs
        .filter(l => l.dateStr === ds)
        .reduce((sum, l) => sum + l.count, 0);
      last7Days.push({ 
        name: d.toLocaleDateString(undefined, { weekday: 'short' }), 
        total: count 
      });
    }

    return { todayTotal, todaySets, weekTotal, monthTotal, last7Days, allTime: exerciseLogs.reduce((s, l) => s + l.count, 0) };
  }, [logs, activeExercise]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-900 text-white">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-blue-500/30 pb-24">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 p-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg shadow-lg shadow-blue-900/20">
              <TrendingUp size={24} className="text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Tracker Pro</h1>
          </div>
          <button 
            onClick={toggleCloudSync}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
              isCloudEnabled ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            {isCloudEnabled ? <Cloud size={14} /> : <CloudOff size={14} />}
            {isCloudEnabled ? 'Cloud Synced' : 'Local Only'}
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4">
        {activeTab === 'dashboard' && (
          <div className="space-y-6 animate-in fade-in duration-500">
            {/* Exercise Selector */}
            <div className="flex overflow-x-auto gap-2 pb-2 scrollbar-hide">
              {exercises.map(ex => (
                <button 
                  key={ex} 
                  onClick={() => setActiveExercise(ex)}
                  className={`px-4 py-2 rounded-xl whitespace-nowrap text-sm font-bold transition-all ${
                    activeExercise === ex 
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' 
                      : 'bg-slate-900 text-slate-400 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  {ex}
                </button>
              ))}
            </div>

            {/* Today's Progress Banner */}
            <div className="bg-blue-900/20 border border-blue-500/30 rounded-2xl p-5 flex justify-between items-center shadow-lg">
              <div>
                <p className="text-xs text-blue-400 font-bold uppercase tracking-wider mb-1">Heute</p>
                <p className="text-3xl font-bold text-white">
                  {stats.todayTotal} <span className="text-base font-normal text-slate-400">Wdh.</span>
                </p>
              </div>
              <div className="flex gap-6 text-center">
                <div>
                  <p className="text-xl font-bold text-slate-200">{stats.todaySets}</p>
                  <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-1">Sets</p>
                </div>
                <div>
                  <p className="text-xl font-bold text-slate-200">
                    {stats.todaySets > 0 ? (stats.todayTotal / stats.todaySets).toFixed(1) : 0}
                  </p>
                  <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-1">Avg</p>
                </div>
              </div>
            </div>

            {/* Quick Add */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Neues Set eintragen</h2>
              <div className="flex items-center gap-4">
                <div className="flex-1 flex items-center bg-slate-800 rounded-xl px-4 py-2 border border-slate-700">
                  <button 
                    onClick={() => setInputCount(Math.max(0, inputCount - 1))}
                    className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <input 
                    type="number" 
                    value={inputCount}
                    onChange={(e) => setInputCount(parseInt(e.target.value) || 0)}
                    className="flex-1 bg-transparent text-center text-2xl font-bold focus:outline-none"
                  />
                  <button 
                    onClick={() => setInputCount(inputCount + 1)}
                    className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    <ChevronRight size={20} />
                  </button>
                </div>
                <button 
                  onClick={addLog}
                  className="bg-blue-600 hover:bg-blue-500 text-white p-4 rounded-xl shadow-lg shadow-blue-900/40 transition-all active:scale-95"
                >
                  <Plus size={24} />
                </button>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-4">
              <StatCard label="Today" value={stats.todayTotal} icon={<Calendar size={18}/>} color="text-blue-400" />
              <StatCard label="This Week" value={stats.weekTotal} icon={<History size={18}/>} color="text-purple-400" />
              <StatCard label="This Month" value={stats.monthTotal} icon={<BarChart2 size={18}/>} color="text-emerald-400" />
              <StatCard label="Total" value={stats.allTime} icon={<Award size={18}/>} color="text-amber-400" />
            </div>

            {/* Chart */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-6">Last 7 Days</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.last7Days}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                    <Tooltip 
                      cursor={{fill: '#1e293b'}}
                      contentStyle={{backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '8px'}}
                    />
                    <Bar dataKey="total" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-300">
            <h2 className="text-xl font-bold mb-4 px-2">Verlauf</h2>

            <div className="flex overflow-x-auto gap-2 pb-2 px-2 scrollbar-hide">
              {exercises.map(ex => (
                <button 
                  key={ex} 
                  onClick={() => setActiveExercise(ex)}
                  className={`px-4 py-1.5 rounded-full whitespace-nowrap text-xs font-bold transition-all ${
                    activeExercise === ex 
                      ? 'bg-blue-600 text-white' 
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {ex}
                </button>
              ))}
            </div>

            {logs.filter(l => l.exercise === activeExercise || (!l.exercise && activeExercise === 'Pull-ups')).length === 0 ? (
              <div className="text-center py-20 text-slate-500">
                <div className="bg-slate-900 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <History size={32} />
                </div>
                <p>Noch keine Sets eingetragen.</p>
              </div>
            ) : (
              logs.filter(l => l.exercise === activeExercise || (!l.exercise && activeExercise === 'Pull-ups')).map((log) => (
                <div key={log.id} className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex items-center justify-between group">
                  <div className="flex items-center gap-4">
                    <div className="bg-slate-800 h-12 w-12 rounded-xl flex items-center justify-center text-xl font-bold text-blue-400">
                      {log.count}
                    </div>
                    <div>
                      <p className="font-medium">{log.exercise || 'Pull-ups'}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(log.timestamp).toLocaleDateString()} • {new Date(log.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => deleteLog(log.id)}
                    className="p-2 text-slate-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-6 animate-in fade-in">
            <h2 className="text-xl font-bold mb-4 px-2">Einstellungen</h2>
            
            {/* Übungen verwalten */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden p-4 space-y-4">
              <h3 className="font-medium text-slate-200">Übungen verwalten</h3>
              
              <div className="space-y-2">
                {exercises.map(ex => (
                  <div key={ex} className="flex items-center justify-between bg-slate-800 p-3 rounded-xl border border-slate-700">
                    <span className="text-sm font-medium">{ex}</span>
                    <button 
                      onClick={() => {
                        if (exercises.length > 1) {
                          setExercises(exercises.filter(e => e !== ex));
                          if (activeExercise === ex) setActiveExercise(exercises[0]);
                        }
                      }}
                      className={`p-1.5 rounded-lg transition-colors ${exercises.length > 1 ? 'text-slate-400 hover:text-red-400 hover:bg-red-400/10' : 'text-slate-600 cursor-not-allowed'}`}
                      disabled={exercises.length <= 1}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-800">
                <input 
                  type="text" 
                  value={newExercise}
                  onChange={(e) => setNewExercise(e.target.value)}
                  placeholder="Neue Übung..."
                  className="flex-1 bg-slate-800 rounded-xl px-4 py-2 border border-slate-700 text-sm focus:outline-none focus:border-blue-500"
                  onKeyDown={(e) => { if(e.key === 'Enter') {
                    if (newExercise.trim() && !exercises.includes(newExercise.trim())) {
                      setExercises([...exercises, newExercise.trim()]);
                      setNewExercise('');
                    }
                  }}}
                />
                <button 
                  onClick={() => {
                    if (newExercise.trim() && !exercises.includes(newExercise.trim())) {
                      setExercises([...exercises, newExercise.trim()]);
                      setNewExercise('');
                    }
                  }}
                  className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl transition-colors"
                >
                  <Plus size={20} />
                </button>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <p className="font-medium">Cloud Storage</p>
                  <p className="text-xs text-slate-500">Save progress to your account</p>
                </div>
                <button 
                  onClick={toggleCloudSync}
                  className={`w-12 h-6 rounded-full transition-colors relative ${isCloudEnabled ? 'bg-blue-600' : 'bg-slate-700'}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${isCloudEnabled ? 'left-7' : 'left-1'}`} />
                </button>
              </div>

              {isCloudEnabled && (
                <div className="p-4 border-b border-slate-800 bg-blue-900/10">
                  <div className="mb-4">
                    <p className="font-medium text-sm mb-1 text-blue-400 flex items-center gap-2">
                      <Smartphone size={16} /> Dein Sync-Code
                    </p>
                    <div className="bg-slate-950 p-3 rounded-xl border border-blue-500/30 text-center">
                      <span className="text-2xl font-mono tracking-widest font-bold text-white">{syncId}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-2">
                      Gib diesen Code auf deinem anderen Gerät ein, um die Daten zu synchronisieren.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-800/50">
                    <p className="font-medium text-sm mb-2 text-slate-300">Anderes Gerät verknüpfen</p>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        value={inputSyncId}
                        onChange={(e) => setInputSyncId(e.target.value)}
                        placeholder="Code eingeben..."
                        className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-blue-500"
                      />
                      <button 
                        onClick={linkDevice}
                        className="bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-xl transition-colors text-sm font-medium flex items-center gap-2"
                      >
                        <RefreshCw size={16} /> Sync
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="p-4 flex items-center justify-between">
                <div>
                  <p className="font-medium">User ID</p>
                  <p className="text-[10px] text-slate-500 font-mono break-all">{user?.uid || 'Not signed in'}</p>
                </div>
              </div>
            </div>

            <div className="p-2">
              <button 
                onClick={() => {
                  if(confirm("Clear all local data? This cannot be undone.")) {
                    localStorage.removeItem('pullup_logs');
                    setLogs([]);
                  }
                }}
                className="w-full bg-red-500/10 text-red-400 border border-red-500/20 py-3 rounded-xl font-medium hover:bg-red-500/20 transition-colors"
              >
                Reset Local Data
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-slate-900/90 backdrop-blur-lg border-t border-slate-800 pb-safe">
        <div className="max-w-2xl mx-auto flex justify-around p-3">
          <NavButton 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')} 
            icon={<TrendingUp size={20}/>} 
            label="Home" 
          />
          <NavButton 
            active={activeTab === 'history'} 
            onClick={() => setActiveTab('history')} 
            icon={<History size={20}/>} 
            label="History" 
          />
          <NavButton 
            active={activeTab === 'settings'} 
            onClick={() => setActiveTab('settings')} 
            icon={<Settings size={20}/>} 
            label="Settings" 
          />
        </div>
      </nav>
    </div>
  );
};

const StatCard = ({ label, value, icon, color }) => (
  <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl shadow-lg">
    <div className="flex items-center justify-between mb-2">
      <span className="text-slate-500">{icon}</span>
      <span className={`text-2xl font-bold ${color}`}>{value}</span>
    </div>
    <p className="text-xs font-medium text-slate-400 uppercase tracking-tight">{label}</p>
  </div>
);

const NavButton = ({ active, onClick, icon, label }) => (
  <button 
    onClick={onClick}
    className={`flex flex-col items-center gap-1 transition-all ${active ? 'text-blue-400' : 'text-slate-500'}`}
  >
    <div className={`p-1 rounded-lg transition-colors ${active ? 'bg-blue-400/10' : ''}`}>
      {icon}
    </div>
    <span className="text-[10px] font-medium uppercase tracking-widest">{label}</span>
  </button>
);

export default App;