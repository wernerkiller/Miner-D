
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ScrollView, TextInput, Alert, Platform } from 'react-native';

// Mine Predictor - Expo React Native single-file app
// Notes:
// - This is a minimal, self-contained Expo app (App.js) that implements the same features:
//   - 5x5 grid (1..25)
//   - Modes: random, tracking, seeded, scanner (simulated)
//   - Per-game manager saved to AsyncStorage (uses local JSON file substitute on web)
// - To build an APK: follow README instructions in the project root.

import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Crypto from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'mine_predictor_games_v1';

export default function App() {
  const [mode, setMode] = useState('random');
  const [games, setGames] = useState({});
  const [selectedGameId, setSelectedGameId] = useState(null);
  const [lastGuess, setLastGuess] = useState(null);
  const [message, setMessage] = useState('');
  const [scanAnimating, setScanAnimating] = useState(false);

  // New game form
  const [newName, setNewName] = useState('');
  const [clientSeed, setClientSeed] = useState('');
  const [serverSeedPlain, setServerSeedPlain] = useState('');
  const [serverSeedHash, setServerSeedHash] = useState('');
  const [nonce, setNonce] = useState('0');
  const [nextServerHash, setNextServerHash] = useState('');

  useEffect(() => {
    loadGames();
  }, []);

  async function loadGames() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setGames({});
        return;
      }
      setGames(JSON.parse(raw));
    } catch (e) {
      console.warn('Failed loading games', e);
      setGames({});
    }
  }

  async function saveGames(obj) {
    setGames(obj);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  }

  function createNewGame() {
    if (!newName.trim()) {
      setMessage('Give the game a name.');
      return;
    }
    const id = 'game_' + Date.now();
    const game = {
      id,
      name: newName.trim(),
      createdAt: Date.now(),
      meta: {
        clientSeed: clientSeed || null,
        serverSeedPlain: serverSeedPlain || null,
        serverSeedHash: serverSeedHash || null,
        nonce: Number(nonce) || 0,
        nextServerHash: nextServerHash || null,
      },
      state: {
        tileStatus: Array(25).fill(0),
        history: [],
      },
    };
    const copy = { ...games, [id]: game };
    saveGames(copy);
    setSelectedGameId(id);
    setNewName('');
    setClientSeed('');
    setServerSeedPlain('');
    setServerSeedHash('');
    setNonce('0');
    setNextServerHash('');
    setMessage('Game created.');
  }

  function deleteGame(id) {
    Alert.alert('Delete', 'Delete this saved game?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const copy = { ...games };
        delete copy[id];
        await saveGames(copy);
        setSelectedGameId(Object.keys(copy)[0] || null);
      }},
    ]);
  }

  function updateSelectedGame(updater) {
    if (!selectedGameId) return;
    const g = games[selectedGameId];
    const newState = updater(g.state);
    const updated = { ...g, state: { ...g.state, ...newState } };
    const copy = { ...games, [selectedGameId]: updated };
    saveGames(copy);
  }

  function markTile(index, status) {
    updateSelectedGame((s) => {
      const ts = [...s.tileStatus];
      ts[index] = status;
      const history = [...s.history, { time: Date.now(), index, status }];
      return { tileStatus: ts, history };
    });
  }

  function randomPick() {
    const r = Math.floor(Math.random() * 25) + 1;
    setLastGuess(r);
    setMessage('Random pick: ' + r);
  }

  async function seededPick(clientSeedVal, serverSeedVal, nonceVal) {
    try {
      const text = `${clientSeedVal || ''}:${serverSeedVal || ''}:${nonceVal || 0}`;
      const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);
      // take first 8 hex chars as uint32
      const first8 = hash.slice(0, 8);
      const num = parseInt(first8, 16);
      const index = (num % 25) + 1;
      return index;
    } catch (e) {
      console.warn(e);
      return Math.floor(Math.random() * 25) + 1;
    }
  }

  async function doSeededPrediction() {
    if (!selectedGameId) {
      setMessage('Select or create a game with seeds to use seeded mode.');
      return;
    }
    const g = games[selectedGameId];
    if (!g?.meta?.serverSeedPlain) {
      setMessage('This game does not have the plain server seed stored.');
      return;
    }
    const pick = await seededPick(g.meta.clientSeed || '', g.meta.serverSeedPlain, Number(g.meta.nonce || 0));
    setLastGuess(pick);
    setMessage('Seeded pick: ' + pick);
  }

  async function runScanner() {
    if (scanAnimating) return;
    setScanAnimating(true);
    setMessage('Scanning...');
    await new Promise((res) => setTimeout(res, 1500));
    let pick = null;
    if (selectedGameId) {
      const g = games[selectedGameId];
      if (g?.meta?.serverSeedPlain) {
        pick = await seededPick(g.meta.clientSeed || '', g.meta.serverSeedPlain, Number(g.meta.nonce || 0));
      } else {
        pick = Math.floor(Math.random() * 25) + 1;
      }
    } else {
      pick = Math.floor(Math.random() * 25) + 1;
    }
    setLastGuess(pick);
    setMessage('Scanner result: ' + pick);
    setScanAnimating(false);
  }

  function resetTracking() {
    if (!selectedGameId) return;
    Alert.alert('Reset', 'Reset tile tracking for this game?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', onPress: async () => {
        const g = games[selectedGameId];
        const updated = { ...g, state: { tileStatus: Array(25).fill(0), history: [] } };
        const copy = { ...games, [selectedGameId]: updated };
        await saveGames(copy);
        setMessage('Tracking reset.');
      }},
    ]);
  }

  async function exportGames() {
    const dataStr = JSON.stringify(games, null, 2);
    const path = FileSystem.documentDirectory + 'mine_predictor_export.json';
    await FileSystem.writeAsStringAsync(path, dataStr, { encoding: FileSystem.EncodingType.UTF8 });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(path);
    } else {
      Alert.alert('Export', 'Export saved to: ' + path);
    }
  }

  async function importGamesJson(jsonText) {
    try {
      const obj = JSON.parse(jsonText);
      await saveGames(obj);
      setMessage('Import successful.');
    } catch (err) {
      setMessage('Import failed: ' + err.message);
    }
  }

  function updateMetaField(field, value) {
    if (!selectedGameId) return;
    const g = games[selectedGameId];
    const meta = { ...g.meta, [field]: value };
    const updated = { ...g, meta };
    const copy = { ...games, [selectedGameId]: updated };
    saveGames(copy);
  }

  const currentGame = selectedGameId ? games[selectedGameId] : null;
  const tileStatus = currentGame ? currentGame.state.tileStatus : Array(25).fill(0);

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Mine Predictor — Expo</Text>

      <View style={styles.modeRow}>
        <TouchableOpacity style={[styles.modeButton, mode === 'random' && styles.modeActive]} onPress={() => setMode('random')}><Text>Random</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.modeButton, mode === 'tracking' && styles.modeActive]} onPress={() => setMode('tracking')}><Text>Tracking</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.modeButton, mode === 'seeded' && styles.modeActive]} onPress={() => setMode('seeded')}><Text>Seeded</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.modeButton, mode === 'scanner' && styles.modeActive]} onPress={() => setMode('scanner')}><Text>Scanner</Text></TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Games</Text>
        {Object.keys(games).length === 0 && <Text style={styles.small}>No saved games — create one.</Text>}
        {Object.values(games).map((g) => (
          <View key={g.id} style={[styles.gameRow, selectedGameId === g.id && styles.gameRowActive]}>
            <View style={{flex:1}}>
              <Text style={styles.gameName}>{g.name}</Text>
              <Text style={styles.small}>{new Date(g.createdAt).toLocaleString()}</Text>
            </View>
            <View>
              <TouchableOpacity onPress={() => setSelectedGameId(g.id)} style={styles.smallBtn}><Text>Load</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => deleteGame(g.id)} style={[styles.smallBtn, {backgroundColor:'#fcc'}]}><Text>Del</Text></TouchableOpacity>
            </View>
          </View>
        ))}

        <Text style={[styles.sectionTitle, {marginTop:10}]}>Create new game</Text>
        <TextInput placeholder="Game name" value={newName} onChangeText={setNewName} style={styles.input} />
        <TextInput placeholder="Client seed (optional)" value={clientSeed} onChangeText={setClientSeed} style={styles.input} />
        <TextInput placeholder="Server seed plain (optional)" value={serverSeedPlain} onChangeText={setServerSeedPlain} style={styles.input} />
        <TextInput placeholder="Hashed server seed (optional)" value={serverSeedHash} onChangeText={setServerSeedHash} style={styles.input} />
        <TextInput placeholder="Nonce" value={nonce} onChangeText={setNonce} keyboardType="numeric" style={styles.input} />
        <TextInput placeholder="Next server hash" value={nextServerHash} onChangeText={setNextServerHash} style={styles.input} />
        <View style={{flexDirection:'row', gap:8}}>
          <TouchableOpacity onPress={createNewGame} style={[styles.btn, {backgroundColor:'#4f46e5'}]}><Text style={{color:'#fff'}}>Create</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => { setNewName(''); setClientSeed(''); setServerSeedPlain(''); setServerSeedHash(''); setNonce('0'); setNextServerHash(''); }} style={styles.btn}><Text>Clear</Text></TouchableOpacity>
        </View>

        <View style={{marginTop:10}}>
          <Text style={styles.small}>Import / Export</Text>
          <View style={{flexDirection:'row', gap:8, marginTop:6}}>
            <TouchableOpacity onPress={exportGames} style={[styles.btn,{backgroundColor:'#16a34a'}]}><Text style={{color:'#fff'}}>Export</Text></TouchableOpacity>
            <TouchableOpacity onPress={async () => {
              // Quick import dialog: attempt to read from clipboard (not available on web)
              Alert.prompt && Alert.prompt('Paste JSON', 'Paste exported JSON to import', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Import', onPress: importGamesJson }
              ]);
            }} style={styles.btn}><Text>Import</Text></TouchableOpacity>
          </View>
        </View>

      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Grid — {mode}</Text>
        <View style={styles.grid}>
          {Array.from({length:25}).map((_, i) => {
            const status = tileStatus[i];
            const isLast = lastGuess === i+1;
            return (
              <TouchableOpacity key={i} onPress={() => {
                if (mode === 'tracking') {
                  const next = status === 0 ? 1 : status === 1 ? 2 : 0;
                  markTile(i, next);
                } else if (mode === 'random') {
                  setLastGuess(i+1); setMessage('You manually picked ' + (i+1));
                } else {
                  setLastGuess(i+1); setMessage('You manually picked ' + (i+1));
                }
              }} style={[styles.tile, status===0?styles.tileUnknown:status===1?styles.tileSafe:styles.tileBomb, isLast && styles.tileLast]}>
                <Text style={{fontWeight:'700'}}>{i+1}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{flexDirection:'row', gap:8, marginTop:10}}>
          {mode === 'random' && <TouchableOpacity onPress={randomPick} style={[styles.btn, {backgroundColor:'#4f46e5'}]}><Text style={{color:'#fff'}}>Random Guess</Text></TouchableOpacity>}
          {mode === 'tracking' && <>
            <TouchableOpacity onPress={() => setMessage('Tap tiles to cycle statuses: unknown → safe → bomb')} style={styles.btn}><Text>How to track</Text></TouchableOpacity>
            <TouchableOpacity onPress={resetTracking} style={[styles.btn,{backgroundColor:'#fca5a5'}]}><Text>Reset</Text></TouchableOpacity>
          </>}
          {mode === 'seeded' && <TouchableOpacity onPress={doSeededPrediction} style={[styles.btn,{backgroundColor:'#f59e0b'}]}><Text style={{color:'#fff'}}>Seeded Predict</Text></TouchableOpacity>}
          {mode === 'scanner' && <TouchableOpacity onPress={runScanner} style={[styles.btn,{backgroundColor:'#ec4899'}]}><Text style={{color:'#fff'}}>Run Scanner</Text></TouchableOpacity>}
        </View>

        <Text style={{marginTop:8, color:'#6b7280'}}>Last result: {lastGuess ?? '—'}</Text>
        <Text style={{color:'#6b7280'}}>{message}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Selected Game</Text>
        {!currentGame && <Text style={styles.small}>No game selected.</Text>}
        {currentGame && <>
          <Text style={{fontWeight:'700'}}>{currentGame.name}</Text>
          <Text style={styles.small}>Tiles tracked: {currentGame.state.tileStatus.filter(s=>s!==0).length}</Text>
          <Text style={styles.small}>History entries: {currentGame.state.history.length}</Text>

          <Text style={{marginTop:6}}>Client Seed</Text>
          <TextInput value={currentGame.meta.clientSeed || ''} onChangeText={(t)=>updateMetaField('clientSeed', t)} style={styles.input} />

          <Text>Server Seed Plain</Text>
          <TextInput value={currentGame.meta.serverSeedPlain || ''} onChangeText={(t)=>updateMetaField('serverSeedPlain', t)} style={styles.input} />

          <Text>Nonce</Text>
          <TextInput value={String(currentGame.meta.nonce || 0)} onChangeText={(t)=>updateMetaField('nonce', Number(t)||0)} style={styles.input} keyboardType='numeric' />

          <View style={{flexDirection:'row', gap:8}}>
            <TouchableOpacity onPress={async ()=>{ await AsyncStorage.setItem('last_game_json', JSON.stringify(currentGame)); setMessage('Copied game JSON to storage.')}} style={styles.btn}><Text>Save JSON</Text></TouchableOpacity>
            <TouchableOpacity onPress={async ()=>{ updateMetaField('nonce', Number(currentGame.meta.nonce||0)+1); setMessage('Nonce incremented'); }} style={[styles.btn,{backgroundColor:'#e5e7eb'}]}><Text>Inc Nonce</Text></TouchableOpacity>
          </View>

        </>}
        <Text style={styles.small}>Tip: Export the JSON if you want me to modify the app later — paste it when you ask for changes.</Text>
      </View>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, paddingTop: 50, backgroundColor: '#f8fafc' },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  modeButton: { padding: 8, borderRadius: 20, backgroundColor: '#fff', paddingHorizontal: 12 },
  modeActive: { backgroundColor: '#c7b8ff' },
  section: { backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 12 },
  sectionTitle: { fontWeight: '700' },
  small: { color: '#6b7280', fontSize: 12 },
  gameRow: { flexDirection: 'row', padding: 8, borderRadius: 8, backgroundColor: '#f3f4f6', marginTop: 8 },
  gameRowActive: { borderColor: '#6366f1', borderWidth: 2 },
  gameName: { fontWeight: '700' },
  smallBtn: { padding: 6, backgroundColor: '#e5e7eb', borderRadius: 6, marginHorizontal: 4, marginBottom: 4 },
  input: { backgroundColor: '#fff', padding: 8, borderRadius: 8, borderColor: '#e5e7eb', borderWidth: 1, marginTop: 8 },
  btn: { padding: 10, backgroundColor: '#e5e7eb', borderRadius: 8, marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  tile: { width: '18%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', margin: '1%', borderRadius: 8, backgroundColor: '#f3f4f6' },
  tileUnknown: { backgroundColor: '#f3f4f6' },
  tileSafe: { backgroundColor: '#bbf7d0' },
  tileBomb: { backgroundColor: '#fecaca' },
  tileLast: { borderWidth: 3, borderColor: '#7c3aed' },
});
