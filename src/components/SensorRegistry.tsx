import React, { useMemo, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Activity, AlertTriangle, BrainCircuit, Check, Cloud, Droplets, Flame, Plus, Trash2, Wind, X } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';

export interface SensorDefinition {
  key: string;
  name: string;
  unit: string;
  threshold: number | null;
  description: string;
}

export const BUILT_IN_SENSORS: SensorDefinition[] = [
  { key: 'co_raw', name: 'Gas CO', unit: 'ppm', threshold: 1500, description: 'Memantau karbon monoksida dari proses pembakaran dan aktivitas bengkel.' },
  { key: 'pm25', name: 'Partikel PM2.5', unit: 'µg/m³', threshold: 150, description: 'Mengukur partikel halus di udara yang dapat terhirup.' },
  { key: 'temperature', name: 'Suhu Ruang', unit: '°C', threshold: null, description: 'Memantau perubahan suhu di area kerja.' },
  { key: 'humidity', name: 'Kelembapan', unit: '%', threshold: null, description: 'Menunjukkan tingkat kelembapan udara di bengkel.' },
  { key: 'alcohol', name: 'Alkohol', unit: 'ppm', threshold: null, description: 'Mendeteksi uap alkohol atau senyawa volatil di udara.' },
  { key: 'flammable', name: 'Gas mudah terbakar', unit: 'ppm', threshold: 750, description: 'Memantau konsentrasi gas yang berpotensi mudah terbakar.' },
];

interface SensorRegistryProps {
  sensorData: Record<string, number>;
  receivedSensorKeys: Record<string, boolean>;
  isConnected: boolean;
  customSensors: SensorDefinition[];
  onAddSensor: (sensor: SensorDefinition) => void;
  onRemoveSensor: (key: string) => void;
}

function SensorGlyph({ sensorKey, color = '#C3A7FF' }: { sensorKey: string; color?: string }) {
  const iconProps = { size: 22, color, strokeWidth: 1.8 };
  if (sensorKey === 'co_raw') return <Wind {...iconProps} />;
  if (sensorKey === 'pm25') return <Cloud {...iconProps} />;
  if (sensorKey === 'temperature') return <Activity {...iconProps} />;
  if (sensorKey === 'humidity') return <Droplets {...iconProps} />;
  if (sensorKey === 'alcohol') return <BrainCircuit {...iconProps} />;
  if (sensorKey === 'flammable') return <Flame {...iconProps} />;
  return <Activity {...iconProps} />;
}

export default function SensorRegistry({
  sensorData,
  receivedSensorKeys,
  isConnected,
  customSensors,
  onAddSensor,
  onRemoveSensor,
}: SensorRegistryProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [jsonKey, setJsonKey] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('ppm');
  const [threshold, setThreshold] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const sensors = useMemo(() => [...BUILT_IN_SENSORS, ...customSensors], [customSensors]);

  const resetForm = () => {
    setJsonKey('');
    setName('');
    setUnit('ppm');
    setThreshold('');
    setDescription('');
    setFormError('');
  };

  const submitSensor = () => {
    const key = jsonKey.trim();
    const safeThreshold = Number(threshold);

    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)) {
      setFormError('Key JSON harus diawali huruf dan hanya berisi huruf, angka, atau garis bawah.');
      return;
    }
    if (sensors.some((sensor) => sensor.key.toLowerCase() === key.toLowerCase())) {
      setFormError('Key JSON tersebut sudah terdaftar.');
      return;
    }
    if (!name.trim() || !unit.trim() || !description.trim()) {
      setFormError('Lengkapi nama, satuan, dan deskripsi sensor.');
      return;
    }
    if (!Number.isFinite(safeThreshold) || safeThreshold <= 0) {
      setFormError('Ambang batas harus berupa angka lebih besar dari 0.');
      return;
    }

    onAddSensor({
      key,
      name: name.trim(),
      unit: unit.trim(),
      threshold: safeThreshold,
      description: description.trim(),
    });
    resetForm();
    setIsFormOpen(false);
  };

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <View style={styles.headingIcon}>
          <Activity size={23} color="#C3A7FF" />
        </View>
        <View style={styles.headingText}>
          <Text style={styles.heading}>Sensor Bengkel</Text>
          <Text style={styles.subtitle}>Daftar sensor aktif dan ambang pemantauannya.</Text>
        </View>
      </View>

      <View style={styles.summaryCard}>
        <View>
          <Text style={styles.summaryLabel}>Sensor terdaftar</Text>
          <Text style={styles.summaryValue}>{sensors.length}</Text>
        </View>
        <View style={styles.connectionBadge}>
          <View style={[styles.connectionDot, { backgroundColor: isConnected ? '#34D399' : '#F87171' }]} />
          <Text style={styles.connectionText}>{isConnected ? 'ESP32 Terhubung' : 'Menunggu koneksi'}</Text>
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.addButton}
        onPress={() => {
          setFormError('');
          setIsFormOpen((open) => !open);
        }}
      >
        <LinearGradient colors={['#A88CE3', '#8069C4']} style={styles.addButtonGradient}>
          {isFormOpen ? <X size={19} color="#FFF" /> : <Plus size={19} color="#FFF" />}
          <Text style={styles.addButtonText}>{isFormOpen ? 'Tutup Form' : 'Tambah Sensor'}</Text>
        </LinearGradient>
      </TouchableOpacity>

      {isFormOpen && (
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>Daftarkan sensor baru</Text>
          <Text style={styles.formHint}>Key harus sama persis dengan nama properti pada payload JSON MQTT.</Text>

          <Text style={styles.inputLabel}>Key JSON</Text>
          <TextInput value={jsonKey} onChangeText={setJsonKey} placeholder="contoh: h2s" placeholderTextColor="#8998B4" autoCapitalize="none" style={styles.input} />

          <View style={styles.inputPair}>
            <View style={styles.inputColumn}>
              <Text style={styles.inputLabel}>Nama sensor</Text>
              <TextInput value={name} onChangeText={setName} placeholder="Gas H2S" placeholderTextColor="#8998B4" style={styles.input} />
            </View>
            <View style={styles.inputColumn}>
              <Text style={styles.inputLabel}>Satuan</Text>
              <TextInput value={unit} onChangeText={setUnit} placeholder="ppm" placeholderTextColor="#8998B4" style={styles.input} />
            </View>
          </View>

          <Text style={styles.inputLabel}>Ambang batas aman</Text>
          <TextInput value={threshold} onChangeText={setThreshold} placeholder="misalnya 10" placeholderTextColor="#8998B4" keyboardType="decimal-pad" style={styles.input} />

          <Text style={styles.inputLabel}>Kegunaan sensor</Text>
          <TextInput value={description} onChangeText={setDescription} placeholder="Jelaskan fungsi sensor di area bengkel" placeholderTextColor="#8998B4" multiline style={[styles.input, styles.descriptionInput]} />

          {!!formError && <Text style={styles.errorText}>{formError}</Text>}
          <TouchableOpacity activeOpacity={0.85} style={styles.saveButton} onPress={submitSensor}>
            <Check size={18} color="#0D1A38" />
            <Text style={styles.saveButtonText}>Simpan Sensor</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.listHeadingRow}>
        <Text style={styles.listHeading}>Sensor aktif</Text>
        <Text style={styles.listCount}>{sensors.length} item</Text>
      </View>

      {sensors.map((sensor) => {
        const value = sensorData[sensor.key];
        const hasValue = receivedSensorKeys[sensor.key] && typeof value === 'number' && Number.isFinite(value);
        const exceeded = hasValue && sensor.threshold !== null && value > sensor.threshold;
        const online = isConnected && hasValue;

        return (
          <LinearGradient key={sensor.key} colors={['#14294F', '#0D1B39']} style={styles.sensorCard}>
            <View style={styles.sensorCardTop}>
              <View style={styles.sensorIconBadge}>
                <SensorGlyph sensorKey={sensor.key} color={exceeded ? '#FCA5A5' : '#C3A7FF'} />
              </View>
              <View style={styles.sensorTitleBlock}>
                <Text style={styles.sensorName}>{sensor.name}</Text>
                <Text style={styles.sensorKey}>{sensor.key}</Text>
              </View>
              <View style={[styles.statusPill, { backgroundColor: online ? 'rgba(52, 211, 153, 0.14)' : 'rgba(148, 163, 184, 0.14)' }]}>
                <View style={[styles.statusDot, { backgroundColor: online ? '#34D399' : '#94A3B8' }]} />
                <Text style={[styles.statusText, { color: online ? '#6EE7B7' : '#B7C3D7' }]}>{online ? 'Aktif' : 'Offline'}</Text>
              </View>
            </View>

            <Text style={styles.sensorDescription}>{sensor.description}</Text>

            <View style={styles.sensorDetailsRow}>
              <View style={styles.valueBlock}>
                <Text style={styles.detailLabel}>PEMBACAAN</Text>
                <Text style={[styles.sensorValue, exceeded && styles.dangerValue]}>
                  {hasValue ? `${Number.isInteger(value) ? value : value.toFixed(1)} ${sensor.unit}` : `-- ${sensor.unit}`}
                </Text>
              </View>
              <View style={styles.thresholdBlock}>
                <Text style={styles.detailLabel}>BATAS AMAN</Text>
                <Text style={styles.thresholdValue}>
                  {sensor.threshold === null ? 'Belum diatur' : `${sensor.threshold} ${sensor.unit}`}
                </Text>
              </View>
            </View>

            {exceeded && (
              <View style={styles.warningBanner}>
                <AlertTriangle size={16} color="#FCA5A5" />
                <Text style={styles.warningText}>Nilai melewati ambang batas sensor.</Text>
              </View>
            )}

            {customSensors.some((item) => item.key === sensor.key) && (
              <TouchableOpacity style={styles.removeButton} onPress={() => onRemoveSensor(sensor.key)}>
                <Trash2 size={15} color="#FCA5A5" />
                <Text style={styles.removeText}>Hapus sensor</Text>
              </TouchableOpacity>
            )}
          </LinearGradient>
        );
      })}
    </View>
  );
}

const styles = {
  container: { gap: 14, paddingBottom: 20 },
  headingRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, marginBottom: 4 },
  headingIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: 'rgba(181, 154, 239, 0.18)', alignItems: 'center' as const, justifyContent: 'center' as const },
  headingText: { flex: 1 },
  heading: { fontSize: 21, fontWeight: '700' as const, color: '#FFF' },
  subtitle: { fontSize: 12, color: '#D8D0F1', marginTop: 3 },
  summaryCard: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, padding: 16, borderRadius: 18, backgroundColor: 'rgba(13, 27, 57, 0.8)', borderWidth: 1, borderColor: 'rgba(181, 154, 239, 0.18)' },
  summaryLabel: { fontSize: 12, color: '#B9C5DC' },
  summaryValue: { fontSize: 25, fontWeight: '800' as const, color: '#FFF', marginTop: 2 },
  connectionBadge: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 20, backgroundColor: 'rgba(255, 255, 255, 0.07)' },
  connectionDot: { width: 8, height: 8, borderRadius: 4 },
  connectionText: { fontSize: 11, color: '#E7EAF2', fontWeight: '600' as const },
  addButton: { borderRadius: 14, overflow: 'hidden' as const },
  addButtonGradient: { minHeight: 48, borderRadius: 14, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8 },
  addButtonText: { color: '#FFF', fontSize: 14, fontWeight: '700' as const },
  formCard: { padding: 16, borderRadius: 18, backgroundColor: '#102143', borderWidth: 1, borderColor: 'rgba(181, 154, 239, 0.28)', gap: 8 },
  formTitle: { color: '#FFF', fontSize: 17, fontWeight: '700' as const },
  formHint: { color: '#B9C5DC', fontSize: 12, lineHeight: 18, marginBottom: 5 },
  inputPair: { flexDirection: 'row' as const, gap: 10 },
  inputColumn: { flex: 1 },
  inputLabel: { color: '#D8D0F1', fontSize: 12, fontWeight: '600' as const, marginTop: 5, marginBottom: 5 },
  input: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(191, 174, 238, 0.25)', backgroundColor: 'rgba(6, 17, 39, 0.72)', color: '#FFF', fontSize: 14 },
  descriptionInput: { minHeight: 72, textAlignVertical: 'top' as const },
  errorText: { color: '#FCA5A5', fontSize: 12, lineHeight: 17, marginTop: 2 },
  saveButton: { minHeight: 46, borderRadius: 12, marginTop: 6, backgroundColor: '#C5A8FF', flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8 },
  saveButtonText: { color: '#0D1A38', fontWeight: '700' as const, fontSize: 13 },
  listHeadingRow: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, marginTop: 4 },
  listHeading: { color: '#FFF', fontSize: 17, fontWeight: '700' as const },
  listCount: { color: '#C9C2E5', fontSize: 12 },
  sensorCard: { padding: 15, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(181, 154, 239, 0.18)', gap: 11 },
  sensorCardTop: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  sensorIconBadge: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(181, 154, 239, 0.15)', alignItems: 'center' as const, justifyContent: 'center' as const },
  sensorTitleBlock: { flex: 1 },
  sensorName: { color: '#FFF', fontSize: 15, fontWeight: '700' as const },
  sensorKey: { color: '#AAB8D1', fontSize: 11, marginTop: 3 },
  statusPill: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 20 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 10, fontWeight: '700' as const },
  sensorDescription: { color: '#D4DCEE', fontSize: 12, lineHeight: 18 },
  sensorDetailsRow: { flexDirection: 'row' as const, gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255, 255, 255, 0.1)' },
  valueBlock: { flex: 1 },
  thresholdBlock: { flex: 1 },
  detailLabel: { color: '#9EADCA', fontSize: 9, fontWeight: '700' as const, letterSpacing: 0.6 },
  sensorValue: { color: '#FFF', fontSize: 15, fontWeight: '700' as const, marginTop: 4 },
  dangerValue: { color: '#FCA5A5' },
  thresholdValue: { color: '#D7C6FF', fontSize: 13, fontWeight: '600' as const, marginTop: 5 },
  warningBanner: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, padding: 9, borderRadius: 10, backgroundColor: 'rgba(248, 113, 113, 0.12)' },
  warningText: { color: '#FCA5A5', fontSize: 11, fontWeight: '600' as const },
  removeButton: { alignSelf: 'flex-end' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, paddingVertical: 3 },
  removeText: { color: '#FCA5A5', fontSize: 11, fontWeight: '600' as const },
};
