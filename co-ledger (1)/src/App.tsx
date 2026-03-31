import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './lib/supabase';
import { Plus, Receipt, Calculator, Trash2, User, ChevronRight, UserPlus, Copy, Book, Wallet, ArrowRightLeft, LogOut } from 'lucide-react';

// ==========================================
// 1. Helpers & Constants
// ==========================================
const ANIMALS = ['🐼 Panda', '🦊 Fox', '🐱 Cat', '🐶 Dog', '🐰 Rabbit', '🐯 Tiger', '🐸 Frog'];
const getNickname = (uid: string) => {
  if (!uid) return '👻 Guest';
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = uid.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `${ANIMALS[Math.abs(hash) % ANIMALS.length]} ${uid.substring(0, 4)}`;
};

const getShortId = (uid: string) => {
  if (!uid) return '000000';
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = uid.charCodeAt(i) + ((hash << 5) - hash);
  }
  return String(Math.abs(hash) % 900000 + 100000);
};

// ==========================================
// 2. Main App Component
// ==========================================
export default function App() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [allTransactions, setAllTransactions] = useState<any[]>([]);
  const [ledgers, setLedgers] = useState<any[]>([]);
  const [currentLedgerId, setCurrentLedgerId] = useState<string | null>(null);
  const [globalUsers, setGlobalUsers] = useState<Record<string, any>>({});
  const [friends, setFriends] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ledgers');
  
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFriendModal, setShowFriendModal] = useState(false);
  const [showCreateLedgerModal, setShowCreateLedgerModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  // Auth State
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Fetch Profile & Data
  useEffect(() => {
    if (!session?.user) {
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      const uid = session.user.id;

      // 1. Fetch Profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .single();
      setProfile(profileData);

      // 2. Fetch Ledgers
      const { data: ledgersData } = await supabase
        .from('ledgers')
        .select(`
          *,
          ledger_members (user_id)
        `);
      
      if (ledgersData) {
        const myLedgers = ledgersData.map(l => ({
          ...l,
          members: l.ledger_members.map((m: any) => m.user_id)
        }));
        setLedgers(myLedgers);
      }

      // 3. Fetch Friends
      const { data: friendsData } = await supabase
        .from('friends')
        .select('friend_id')
        .eq('user_id', uid);
      setFriends(friendsData?.map(f => f.friend_id) || []);

      // 4. Fetch Global Users (for mapping)
      const { data: usersData } = await supabase
        .from('profiles')
        .select('*');
      const usersMap: Record<string, any> = {};
      usersData?.forEach(u => usersMap[u.id] = u);
      setGlobalUsers(usersMap);

      // 5. Fetch Transactions
      const { data: txData } = await supabase
        .from('transactions')
        .select(`
          *,
          transaction_participants (user_id)
        `);
      
      if (txData) {
        const txs = txData.map(tx => ({
          ...tx,
          participants: tx.transaction_participants.map((p: any) => p.user_id)
        }));
        setAllTransactions(txs);
      }

      setLoading(false);
    };

    fetchData();

    // Real-time Subscriptions
    const txChannel = supabase
      .channel('public:transactions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, () => fetchData())
      .subscribe();

    const ledgerChannel = supabase
      .channel('public:ledgers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ledgers' }, () => fetchData())
      .subscribe();

    return () => {
      supabase.removeChannel(txChannel);
      supabase.removeChannel(ledgerChannel);
    };
  }, [session]);

  const resolveName = (uid: string) => globalUsers[uid]?.nickname || getNickname(uid);

  const currentLedger = useMemo(() => ledgers.find(l => l.id === currentLedgerId), [ledgers, currentLedgerId]);
  const transactions = useMemo(() => {
    if (!currentLedgerId) return [];
    return allTransactions
      .filter(tx => tx.ledger_id === currentLedgerId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [allTransactions, currentLedgerId]);

  const handleLogin = async () => {
    // For demo purposes, we'll use a simple login or anonymous if Supabase supports it
    // In a real app, you'd use email/password or OAuth
    alert("Please configure Supabase Auth (Email/Google) to login.");
  };

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-gray-50 p-4">
        <div className="w-full max-w-md bg-white p-8 rounded-3xl shadow-xl text-center">
          <Book size={64} className="mx-auto text-blue-600 mb-6" />
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Co-Ledger</h1>
          <p className="text-gray-500 mb-8">Shared expense tracking for friends and roommates.</p>
          <button 
            onClick={() => supabase.auth.signInWithOAuth({ provider: 'google' })}
            className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 flex items-center justify-center gap-3"
          >
            <User size={20} />
            Sign in with Google
          </button>
          <p className="mt-6 text-xs text-gray-400">By signing in, you agree to our Terms of Service.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-gray-50 text-gray-900 overflow-hidden font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 hidden md:flex flex-col shadow-sm z-20">
        <div className="p-6 flex items-center justify-center border-b border-gray-100">
          <h1 className="text-3xl font-bold text-blue-600 tracking-tight">Co-Ledger</h1>
        </div>
        
        <nav className="flex-1 p-4 space-y-2">
          <button 
            onClick={() => setActiveTab('ledgers')}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${activeTab === 'ledgers' ? 'bg-blue-50 text-blue-700 shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            <Book size={20} />
            My Ledgers
          </button>
          
          <div className="pt-4 pb-2">
            <p className="px-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Current View</p>
          </div>
          
          <button 
            onClick={() => currentLedgerId && setActiveTab('ledger')}
            disabled={!currentLedgerId}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${!currentLedgerId ? 'opacity-50 cursor-not-allowed' : activeTab === 'ledger' ? 'bg-blue-50 text-blue-700 shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            <Receipt size={20} />
            Transactions
          </button>
          <button 
            onClick={() => currentLedgerId && setActiveTab('settlement')}
            disabled={!currentLedgerId}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${!currentLedgerId ? 'opacity-50 cursor-not-allowed' : activeTab === 'settlement' ? 'bg-blue-50 text-blue-700 shadow-sm' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            <Calculator size={20} />
            Settlement
          </button>
        </nav>

        <div className="p-4 border-t border-gray-100 bg-gray-50/50">
          <div 
            onClick={() => setShowProfileModal(true)}
            className="flex items-center gap-3 mb-4 p-2 rounded-xl hover:bg-gray-200/50 cursor-pointer transition-colors"
          >
            <div className="h-10 w-10 bg-white border border-gray-200 text-xl rounded-full flex items-center justify-center shadow-sm">
              {profile?.avatar_icon || '🐼'}
            </div>
            <div className="flex flex-col overflow-hidden">
              <span className="text-sm font-bold truncate">{profile?.nickname || resolveName(session.user.id)}</span>
              <span className="text-xs text-gray-500 font-mono">ID: {profile?.short_id}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={() => setShowFriendModal(true)}
              className="flex-1 flex items-center justify-center gap-2 bg-white border border-gray-200 text-gray-700 py-2 rounded-xl text-xs font-semibold hover:bg-gray-50 transition-colors shadow-sm"
            >
              <UserPlus size={14} />
              Friends
            </button>
            <button 
              onClick={() => supabase.auth.signOut()}
              className="p-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-colors"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="bg-white px-6 py-4 shadow-sm z-10 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-bold text-gray-900 truncate max-w-md">
              {activeTab === 'ledgers' ? 'My Ledgers' : currentLedger ? currentLedger.name : 'Select Ledger'}
            </h2>
          </div>
          
          <div className="flex md:hidden items-center gap-3">
            <button onClick={() => setShowFriendModal(true)} className="h-9 w-9 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center"><UserPlus size={18} /></button>
            <button onClick={() => setShowProfileModal(true)} className="h-9 w-9 bg-gray-50 text-lg rounded-full flex items-center justify-center border border-gray-200">{profile?.avatar_icon || '🐼'}</button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="max-w-5xl mx-auto">
            {activeTab === 'ledgers' ? (
              <LedgersView 
                ledgers={ledgers} 
                currentLedgerId={currentLedgerId}
                onSelectLedger={(id) => {
                  setCurrentLedgerId(id);
                  setActiveTab('ledger');
                }}
                onCreateNew={() => setShowCreateLedgerModal(true)}
              />
            ) : activeTab === 'ledger' ? (
              <LedgerView 
                transactions={transactions} 
                currentUser={session.user} 
                resolveName={resolveName}
                onDelete={async (id) => {
                  await supabase.from('transactions').delete().eq('id', id);
                }}
              />
            ) : (
              <SettlementView 
                transactions={transactions} 
                allUsers={currentLedger?.members || []} 
                resolveName={resolveName} 
              />
            )}
          </div>
        </main>

        {activeTab === 'ledger' && currentLedgerId && (
          <button
            onClick={() => setShowAddModal(true)}
            className="fixed bottom-24 md:bottom-10 right-6 md:right-10 bg-blue-600 text-white p-4 md:p-5 rounded-full shadow-xl hover:bg-blue-700 hover:scale-105 active:scale-95 transition-all z-20"
          >
            <Plus size={28} />
          </button>
        )}

        {/* Mobile Nav */}
        <nav className="md:hidden bg-white border-t border-gray-200 flex justify-around py-3">
          <button onClick={() => setActiveTab('ledgers')} className={`flex flex-col items-center ${activeTab === 'ledgers' ? 'text-blue-600' : 'text-gray-400'}`}>
            <Book size={24} /><span className="text-[10px] mt-1 font-bold">Ledgers</span>
          </button>
          <button onClick={() => currentLedgerId && setActiveTab('ledger')} disabled={!currentLedgerId} className={`flex flex-col items-center ${activeTab === 'ledger' ? 'text-blue-600' : 'text-gray-400'} ${!currentLedgerId && 'opacity-30'}`}>
            <Receipt size={24} /><span className="text-[10px] mt-1 font-bold">Flow</span>
          </button>
          <button onClick={() => currentLedgerId && setActiveTab('settlement')} disabled={!currentLedgerId} className={`flex flex-col items-center ${activeTab === 'settlement' ? 'text-blue-600' : 'text-gray-400'} ${!currentLedgerId && 'opacity-30'}`}>
            <Calculator size={24} /><span className="text-[10px] mt-1 font-bold">Settle</span>
          </button>
        </nav>
      </div>

      {/* Modals */}
      {showAddModal && <AddTransactionModal onClose={() => setShowAddModal(false)} currentUser={session.user} allUsers={currentLedger?.members || []} resolveName={resolveName} currentLedgerId={currentLedgerId!} />}
      {showCreateLedgerModal && <CreateLedgerModal onClose={() => setShowCreateLedgerModal(false)} currentUser={session.user} friends={friends} resolveName={resolveName} onCreated={(id) => { setCurrentLedgerId(id); setActiveTab('ledger'); setShowCreateLedgerModal(false); }} />}
      {showFriendModal && <AddFriendModal onClose={() => setShowFriendModal(false)} currentUser={session.user} globalUsers={globalUsers} friends={friends} profile={profile} />}
      {showProfileModal && <EditProfileModal onClose={() => setShowProfileModal(false)} currentUser={session.user} profile={profile} />}
    </div>
  );
}

// ==========================================
// Views & Modals
// ==========================================

function LedgersView({ ledgers, currentLedgerId, onSelectLedger, onCreateNew }: any) {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-gray-800">All Ledgers ({ledgers.length})</h2>
        <button onClick={onCreateNew} className="bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-md flex items-center gap-2 text-sm">
          <Plus size={18} /> Create New
        </button>
      </div>
      
      {ledgers.length === 0 ? (
        <div className="bg-white p-12 rounded-3xl text-center border-2 border-dashed border-gray-200">
          <Book className="mx-auto text-gray-300 mb-4" size={48} />
          <h3 className="text-lg font-bold text-gray-700">No ledgers yet</h3>
          <p className="text-gray-500 mb-6">Create a shared ledger to track expenses with friends.</p>
          <button onClick={onCreateNew} className="bg-blue-600 text-white px-6 py-2.5 rounded-full font-bold">Get Started</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {ledgers.map((ledger: any) => (
            <div 
              key={ledger.id} 
              onClick={() => onSelectLedger(ledger.id)}
              className={`bg-white p-6 rounded-3xl shadow-sm border-2 cursor-pointer transition-all hover:shadow-md ${currentLedgerId === ledger.id ? 'border-blue-500 bg-blue-50/20' : 'border-transparent hover:border-gray-200'}`}
            >
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 bg-blue-100 text-blue-600 rounded-2xl"><Wallet size={24} /></div>
              </div>
              <h3 className="font-bold text-gray-900 text-xl mb-1 truncate">{ledger.name}</h3>
              <p className="text-sm text-gray-500">{ledger.members?.length || 1} members</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LedgerView({ transactions, currentUser, resolveName, onDelete }: any) {
  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-gray-400 bg-white rounded-3xl border border-gray-100 shadow-sm">
        <Receipt size={64} className="opacity-20 mb-4" />
        <h3 className="text-lg font-bold text-gray-600">No transactions yet</h3>
        <p className="text-sm">Click the + button to add your first expense.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="divide-y divide-gray-100">
        {transactions.map((tx: any) => (
          <div key={tx.id} className="p-6 flex items-center justify-between hover:bg-gray-50 transition-colors">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-full bg-blue-50 flex items-center justify-center text-blue-500"><Receipt size={24} /></div>
              <div>
                <h3 className="font-bold text-gray-900 text-lg">{tx.title}</h3>
                <p className="text-sm text-gray-500">
                  <span className="font-semibold text-gray-700">{tx.payer_id === currentUser.id ? 'You' : resolveName(tx.payer_id)}</span> paid · {tx.participants.length} split
                </p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <span className="font-black text-xl text-gray-900">¥{Number(tx.amount).toFixed(2)}</span>
              <button onClick={() => onDelete(tx.id)} className="text-red-400 hover:text-red-600 p-1.5 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettlementView({ transactions, allUsers, resolveName }: any) {
  const { balances, transfers } = useMemo(() => {
    const userBalances: Record<string, number> = {};
    allUsers.forEach((u: string) => userBalances[u] = 0);

    transactions.forEach((tx: any) => {
      const amount = Number(tx.amount) || 0;
      if (tx.participants.length === 0) return;
      const splitAmount = amount / tx.participants.length;

      userBalances[tx.payer_id] = (userBalances[tx.payer_id] || 0) + amount;
      tx.participants.forEach((p: string) => {
        userBalances[p] = (userBalances[p] || 0) - splitAmount;
      });
    });

    const balanceArray = Object.keys(userBalances).map(userId => ({ userId, net: userBalances[userId] }));
    const debtors = balanceArray.filter(b => b.net < -0.01).sort((a, b) => a.net - b.net);
    const creditors = balanceArray.filter(b => b.net > 0.01).sort((a, b) => b.net - a.net);
    
    const calculatedTransfers = [];
    let i = 0, j = 0;
    const dCopy = debtors.map(d => ({...d}));
    const cCopy = creditors.map(c => ({...c}));

    while (i < dCopy.length && j < cCopy.length) {
      const debtor = dCopy[i];
      const creditor = cCopy[j];
      const amount = Math.min(Math.abs(debtor.net), creditor.net);
      if (amount > 0.01) calculatedTransfers.push({ from: debtor.userId, to: creditor.userId, amount });
      debtor.net += amount;
      creditor.net -= amount;
      if (Math.abs(debtor.net) < 0.01) i++;
      if (creditor.net < 0.01) j++;
    }

    return { balances: balanceArray, transfers: calculatedTransfers };
  }, [transactions, allUsers]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <section className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 bg-gray-50/50 flex items-center gap-3">
          <ArrowRightLeft className="text-blue-600" size={20} />
          <h2 className="font-bold text-gray-800">Settlement Plan</h2>
        </div>
        <div className="p-6">
          {transfers.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <Calculator size={48} className="mx-auto mb-4 opacity-20" />
              <p className="font-bold text-gray-600">All settled up! 🎉</p>
            </div>
          ) : (
            <div className="space-y-4">
              {transfers.map((t, idx) => (
                <div key={idx} className="bg-gray-50 p-4 rounded-2xl flex items-center justify-between border border-gray-100">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{resolveName(t.from)}</span>
                    <ChevronRight size={14} className="text-gray-400" />
                    <span className="font-bold">{resolveName(t.to)}</span>
                  </div>
                  <span className="text-red-500 font-black text-lg">¥{t.amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 bg-gray-50/50 flex items-center gap-3">
          <Wallet className="text-blue-600" size={20} />
          <h2 className="font-bold text-gray-800">Net Balances</h2>
        </div>
        <div className="divide-y divide-gray-50">
          {balances.filter(b => Math.abs(b.net) > 0.01).map((b, idx) => (
            <div key={idx} className="px-6 py-4 flex justify-between items-center">
              <span className="font-bold text-gray-700">{resolveName(b.userId)}</span>
              <span className={`font-black text-lg ${b.net > 0 ? 'text-green-500' : 'text-red-500'}`}>
                {b.net > 0 ? '+' : ''}{b.net.toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ==========================================
// Modals
// ==========================================

function Modal({ title, onClose, children }: any) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-lg bg-white rounded-3xl p-8 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-800 bg-gray-100 rounded-full p-2"><Plus size={24} className="rotate-45" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AddTransactionModal({ onClose, currentUser, allUsers, resolveName, currentLedgerId }: any) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [participants, setParticipants] = useState(allUsers);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (!title || !amount || participants.length === 0) return;
    setLoading(true);
    const { data: tx, error } = await supabase.from('transactions').insert({
      title,
      amount: parseFloat(amount),
      ledger_id: currentLedgerId,
      payer_id: currentUser.id,
      created_by: currentUser.id
    }).select().single();

    if (tx) {
      await supabase.from('transaction_participants').insert(
        participants.map((uid: string) => ({ transaction_id: tx.id, user_id: uid }))
      );
    }
    setLoading(false);
    onClose();
  };

  return (
    <Modal title="Add Expense" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-gray-50 p-5 rounded-2xl flex items-center border border-gray-200 focus-within:border-blue-500 transition-all">
          <span className="text-3xl font-bold text-gray-400 mr-3">¥</span>
          <input type="number" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" className="bg-transparent w-full text-4xl font-black outline-none" autoFocus required />
        </div>
        <input type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="What was it for?" className="w-full p-4 bg-gray-50 rounded-2xl border border-gray-200 outline-none font-medium" required />
        <div>
          <label className="block text-sm font-bold text-gray-700 mb-3">Split with ({participants.length})</label>
          <div className="flex flex-wrap gap-2">
            {allUsers.map((uid: string) => (
              <button
                key={uid} type="button"
                onClick={() => setParticipants((p: any) => p.includes(uid) ? p.filter((id: string) => id !== uid) : [...p, uid])}
                className={`px-4 py-2 rounded-full text-sm font-bold border-2 transition-all ${participants.includes(uid) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200'}`}
              >
                {resolveName(uid)}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" disabled={loading} className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl shadow-lg hover:bg-blue-700 disabled:opacity-50">
          {loading ? 'Saving...' : 'Save Expense'}
        </button>
      </form>
    </Modal>
  );
}

function CreateLedgerModal({ onClose, currentUser, friends, resolveName, onCreated }: any) {
  const [name, setName] = useState('');
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    const { data: ledger } = await supabase.from('ledgers').insert({
      name: name.trim(),
      created_by: currentUser.id
    }).select().single();

    if (ledger) {
      const members = [currentUser.id, ...selectedFriends];
      await supabase.from('ledger_members').insert(
        members.map(uid => ({ ledger_id: ledger.id, user_id: uid }))
      );
      onCreated(ledger.id);
    }
    setLoading(false);
  };

  return (
    <Modal title="New Ledger" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-6">
        <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Ledger Name (e.g. Trip to Tokyo)" className="w-full p-4 bg-gray-50 rounded-2xl border border-gray-200 outline-none font-medium" autoFocus required />
        <div>
          <label className="block text-sm font-bold text-gray-700 mb-3">Invite Friends</label>
          <div className="flex flex-wrap gap-2">
            {friends.map((uid: string) => (
              <button
                key={uid} type="button"
                onClick={() => setSelectedFriends(f => f.includes(uid) ? f.filter(id => id !== uid) : [...f, uid])}
                className={`px-4 py-2 rounded-full text-sm font-bold border-2 transition-all ${selectedFriends.includes(uid) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200'}`}
              >
                {resolveName(uid)}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" disabled={loading} className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl shadow-lg hover:bg-blue-700 disabled:opacity-50">
          {loading ? 'Creating...' : 'Create Ledger'}
        </button>
      </form>
    </Modal>
  );
}

function AddFriendModal({ onClose, currentUser, globalUsers, friends, profile }: any) {
  const [inputId, setInputId] = useState('');
  const [message, setMessage] = useState('');

  const handleAdd = async (e: any) => {
    e.preventDefault();
    const friend = Object.values(globalUsers).find((u: any) => u.short_id === inputId);
    if (!friend) return setMessage('User not found');
    if (friend.id === currentUser.id) return setMessage('Cannot add yourself');
    if (friends.includes(friend.id)) return setMessage('Already friends');

    await supabase.from('friends').insert({ user_id: currentUser.id, friend_id: friend.id });
    setMessage('Friend added!');
    setTimeout(onClose, 1000);
  };

  return (
    <Modal title="Add Friend" onClose={onClose}>
      <div className="bg-blue-50 p-6 rounded-2xl mb-8 flex justify-between items-center">
        <div><p className="text-xs font-bold text-blue-800 mb-1">Your ID</p><p className="text-3xl font-mono font-black text-blue-600">{profile?.short_id}</p></div>
        <button onClick={() => navigator.clipboard.writeText(profile?.short_id)} className="h-12 w-12 bg-white text-blue-600 rounded-full flex items-center justify-center shadow-md"><Copy size={20} /></button>
      </div>
      <form onSubmit={handleAdd} className="space-y-4">
        <input type="text" maxLength={6} value={inputId} onChange={e => setInputId(e.target.value)} placeholder="Enter Friend's 6-digit ID" className="w-full p-4 bg-gray-50 rounded-2xl border border-gray-200 outline-none font-mono text-2xl text-center font-bold" required />
        {message && <p className="text-center text-sm font-bold text-blue-600">{message}</p>}
        <button type="submit" className="w-full bg-gray-900 text-white font-bold py-4 rounded-2xl shadow-xl hover:bg-black">Add Friend</button>
      </form>
    </Modal>
  );
}

function EditProfileModal({ onClose, currentUser, profile }: any) {
  const [nickname, setNickname] = useState(profile?.nickname || '');
  const [avatar, setAvatar] = useState(profile?.avatar_icon || '🐼');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    await supabase.from('profiles').update({ nickname, avatar_icon: avatar }).eq('id', currentUser.id);
    setLoading(false);
    onClose();
  };

  return (
    <Modal title="Edit Profile" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex justify-center gap-4 bg-gray-50 p-4 rounded-2xl">
          {['🐼', '🦊', '🐱', '🐶', '🐰', '🐯', '🐸'].map(icon => (
            <button key={icon} type="button" onClick={() => setAvatar(icon)} className={`text-3xl p-2 rounded-xl transition-all ${avatar === icon ? 'bg-white shadow-md scale-110' : 'opacity-40'}`}>{icon}</button>
          ))}
        </div>
        <input type="text" value={nickname} onChange={e => setNickname(e.target.value)} placeholder="Nickname" className="w-full p-4 bg-gray-50 rounded-2xl border border-gray-200 outline-none font-medium" required />
        <button type="submit" disabled={loading} className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl shadow-lg hover:bg-blue-700">
          {loading ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </Modal>
  );
}
