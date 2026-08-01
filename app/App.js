import React, { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, View, Text, TextInput, TouchableOpacity, FlatList, Platform, Alert, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import io from 'socket.io-client';
import Constants from 'expo-constants';

const apiUrl = Constants.expoConfig.extra.apiUrl;
const socketUrl = Constants.expoConfig.extra.socketUrl;

export default function App() {
  const [agents, setAgents] = useState([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('active');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('admin@hermes.com');
  const [authPassword, setAuthPassword] = useState('Password123!');
  const [showRegister, setShowRegister] = useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dashboard, setDashboard] = useState({ total: 0, active: 0, inactive: 0 });

  useEffect(() => {
    if (!user) return;

    fetchAgents();
    const socket = io(socketUrl, { transports: ['websocket'] });

    socket.on('connect', () => {
      console.log('Socket connected');
    });

    socket.on('agentUpdate', (update) => {
      Alert.alert('Agent update', `${update.name} - ${update.status}`);
      fetchAgents();
    });

    return () => {
      socket.disconnect();
    };
  }, [user]);

  const updateDashboard = (agentsList) => {
    const total = agentsList.length;
    const active = agentsList.filter((item) => item.status === 'active').length;
    const inactive = total - active;
    setDashboard({ total, active, inactive });
  };

  const fetchAgents = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${apiUrl}/api/agents`, { credentials: 'include' });
      const data = await response.json();
      setAgents(data);
      updateDashboard(data);
    } catch (error) {
      console.error('Failed to load agents', error);
    } finally {
      setLoading(false);
    }
  };

  const register = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${apiUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: authName, email: authEmail, password: authPassword }),
      });

      const data = await response.json();
      if (!response.ok) {
        return Alert.alert('Registration failed', data.error || 'Could not register');
      }
      setUser(data.user);
      setAuthName('');
      setAuthEmail('');
      setAuthPassword('');
      setShowRegister(false);
      fetchAgents();
    } catch (error) {
      console.error('Registration error', error);
    } finally {
      setLoading(false);
    }
  };

  const login = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: authEmail, password: authPassword }),
      });

      const data = await response.json();
      if (!response.ok) {
        return Alert.alert('Login failed', data.error || 'Invalid credentials');
      }
      setUser(data.user);
      fetchAgents();
    } catch (error) {
      console.error('Login error', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSubmit = () => {
    if (showRegister) {
      return register();
    }
    return login();
  };

  const logout = async () => {
    await fetch(`${apiUrl}/api/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
    setUser(null);
    setAgents([]);
  };

  const createAgent = async () => {
    if (!name.trim()) return Alert.alert('Validation', 'Name is required.');
    try {
      await fetch(`${apiUrl}/api/agents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name, email, phone, status, notes }),
      });
      setName('');
      setEmail('');
      setPhone('');
      setNotes('');
      fetchAgents();
    } catch (error) {
      console.error('Failed to create agent', error);
    }
  };

  const canManageAgents = user && ['owner', 'dispatcher', 'admin'].includes(user.role);

  const renderAgentItem = ({ item }) => (
    <View style={styles.agentCard}>
      <Text style={styles.agentName}>{item.name}</Text>
      <Text style={styles.agentText}>Status: {item.status}</Text>
      <Text style={styles.agentText}>Email: {item.email || '—'}</Text>
      <Text style={styles.agentText}>Phone: {item.phone || '—'}</Text>
      <Text style={styles.agentText}>Notes: {item.notes || 'No notes'}</Text>
    </View>
  );

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="auto" />
        <Text style={styles.title}>{showRegister ? 'Register' : 'Hermes Login'}</Text>
        <View style={styles.form}>
          {showRegister ? (
            <TextInput placeholder="Name" value={authName} onChangeText={setAuthName} style={styles.input} />
          ) : null}
          <TextInput placeholder="Email" value={authEmail} onChangeText={setAuthEmail} style={styles.input} keyboardType="email-address" autoCapitalize="none" />
          <TextInput placeholder="Password" value={authPassword} onChangeText={setAuthPassword} style={styles.input} secureTextEntry />
          <TouchableOpacity style={styles.button} onPress={handleAuthSubmit} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? (showRegister ? 'Registering…' : 'Logging in…') : (showRegister ? 'Register' : 'Login')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowRegister(!showRegister)}>
            <Text style={styles.switchText}>
              {showRegister ? 'Already have an account? Login' : 'Create an account'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <Text style={styles.title}>Dashboard</Text>
      <View style={styles.dashboardCard}>
        <Text style={styles.dashboardText}>Welcome, {user.name} ({user.role})</Text>
        {user.accountName ? <Text style={styles.dashboardText}>{user.accountName}{user.tier ? ` · ${user.tier} tier` : ''}</Text> : null}
        <Text style={styles.dashboardText}>Total agents: {dashboard.total}</Text>
        <Text style={styles.dashboardText}>Active agents: {dashboard.active}</Text>
        <Text style={styles.dashboardText}>Inactive agents: {dashboard.inactive}</Text>
      </View>
      {canManageAgents ? (
        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Add new agent</Text>
          <TextInput placeholder="Name" value={name} onChangeText={setName} style={styles.input} />
          <TextInput placeholder="Email" keyboardType="email-address" value={email} onChangeText={setEmail} style={styles.input} />
          <TextInput placeholder="Phone" keyboardType="phone-pad" value={phone} onChangeText={setPhone} style={styles.input} />
          <TextInput placeholder="Notes" value={notes} onChangeText={setNotes} style={styles.textarea} multiline />
          <TouchableOpacity style={styles.button} onPress={createAgent} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? 'Saving…' : 'Add Agent'}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            {user.role === 'tech'
              ? "You're signed in as a tech. Your route lives in the Manifold dispatch board your dispatcher sends you — this app is agent records only, and adding/editing those needs an owner or dispatcher."
              : 'Only the shop owner or a dispatcher can add or manage agents. Ask them to grant you access.'}
          </Text>
        </View>
      )}
      {loading ? <ActivityIndicator size="large" color="#2563eb" /> : null}
      <FlatList
        data={agents}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderAgentItem}
        contentContainerStyle={styles.listContainer}
      />
      <TouchableOpacity style={styles.logoutButton} onPress={logout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
    paddingTop: Platform.OS === 'android' ? 30 : 0,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginVertical: 16,
  },
  form: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  input: {
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
  },
  textarea: {
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 14,
    height: 90,
    marginBottom: 12,
    textAlignVertical: 'top',
  },
  button: {
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
  },
  listContainer: {
    paddingBottom: 32,
  },
  agentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  agentName: {
    fontSize: 18,
    fontWeight: '700',
  },
  agentText: {
    fontSize: 14,
    marginTop: 4,
  },
  dashboardCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  dashboardText: {
    fontSize: 16,
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 10,
  },
  logoutButton: {
    backgroundColor: '#f87171',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 24,
  },
  logoutText: {
    color: '#fff',
    fontWeight: '600',
  },
  switchText: {
    color: '#2563eb',
    marginTop: 12,
    textAlign: 'center',
    fontWeight: '600',
  },
  notice: {
    backgroundColor: '#fef3c7',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  noticeText: {
    color: '#92400e',
    fontSize: 15,
    lineHeight: 22,
  },
});