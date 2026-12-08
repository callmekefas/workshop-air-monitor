import React, { useMemo, useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { Activity, CalendarDays, Download, FileText, TrendingUp } from 'lucide-react-native';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { BUILT_IN_SENSORS, type SensorDefinition } from './SensorRegistry';

export interface HistoryRecord {
  timestamp: string;
  readings: Record<string, number>;
}

type Period = 'day' | 'week' | 'month';

interface HistoryDashboardProps {
  records: HistoryRecord[];
  customSensors: SensorDefinition[];
}

const PERIODS: { key: Period; label: string; duration: number }[] = [
  { key: 'day', label: '24 Jam', duration: 24 * 60 * 60 * 1000 },
  { key: 'week', label: '7 Hari', duration: 7 * 24 * 60 * 60 * 1000 },
  { key: 'month', label: '30 Hari', duration: 30 * 24 * 60 * 60 * 1000 },
];

function formatTime(timestamp: string) {
  return new Date(timestamp).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function csvCell(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function escapeHtml(value: string | number) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export default function HistoryDashboard({ records, customSensors }: HistoryDashboardProps) {
  const [period, setPeriod] = useState<Period>('day');
  const [selectedSensorKey, setSelectedSensorKey] = useState('pm25');
  const [exporting, setExporting] = useState(false);
  const sensors = useMemo(() => [...BUILT_IN_SENSORS, ...customSensors], [customSensors]);
  const selectedSensor = sensors.find((sensor) => sensor.key === selectedSensorKey) ?? sensors[0];
  const currentPeriod = PERIODS.find((item) => item.key === period) ?? PERIODS[0];

  const periodRecords = useMemo(() => {
    const cutoff = Date.now() - currentPeriod.duration;
    return records
      .filter((record) => new Date(record.timestamp).getTime() >= cutoff)
      .filter((record) => typeof record.readings[selectedSensor.key] === 'number')
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [currentPeriod.duration, records, selectedSensor.key]);

  const values = periodRecords.map((record) => record.readings[selectedSensor.key]);
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const peakValue = values.length ? Math.max(...values) : null;
  const lowestValue = values.length ? Math.min(...values) : null;
  const peakRecord = peakValue === null
    ? null
    : periodRecords.find((record) => record.readings[selectedSensor.key] === peakValue) ?? null;
  const chartRecords = periodRecords.length > 24
    ? periodRecords.filter((_, index) => index % Math.ceil(periodRecords.length / 24) === 0).slice(-24)
    : periodRecords;
  const chartValues = chartRecords.map((record) => record.readings[selectedSensor.key]);
  const chartMin = chartValues.length ? Math.min(...chartValues) : 0;
  const chartMax = chartValues.length ? Math.max(...chartValues) : 1;
  const chartRange = chartMax - chartMin || 1;
  const chartPoints = chartValues.map((value, index) => {
    const x = chartValues.length <= 1 ? 160 : 10 + (index / (chartValues.length - 1)) * 300;
    const y = 144 - ((value - chartMin) / chartRange) * 118;
    return `${x},${y}`;
  }).join(' ');

  const exportCsv = async () => {
    if (!selectedSensor || !periodRecords.length) return;
    const lines = [
      ['Waktu', 'Sensor', 'Key JSON', 'Nilai', 'Satuan'].map(csvCell).join(','),
      ...[...periodRecords].reverse().map((record) => [
        new Date(record.timestamp).toLocaleString('id-ID'),
        selectedSensor.name,
        selectedSensor.key,
        record.readings[selectedSensor.key],
        selectedSensor.unit,
      ].map(csvCell).join(',')),
    ];
    const csv = `\uFEFF${lines.join('\r\n')}`;
    const filename = `riwayat-${selectedSensor.key}-${period}.csv`;

    if (Platform.OS === 'web') {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      return;
    }

    const file = new File(Paths.cache, filename);
    if (file.exists) file.delete();
    file.create();
    await file.write(csv);
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Ekspor riwayat CSV' });
  };

  const exportPdf = async () => {
    if (!selectedSensor || !periodRecords.length) return;
    const rows = [...periodRecords].reverse().map((record) => `
      <tr><td>${escapeHtml(formatTime(record.timestamp))}</td><td>${escapeHtml(record.readings[selectedSensor.key])} ${escapeHtml(selectedSensor.unit)}</td></tr>
    `).join('');
    const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
      body{font-family:Arial,sans-serif;color:#17213d;padding:28px}h1{color:#51427e;margin-bottom:4px}
      .meta{color:#667085;margin-bottom:22px}.stats{display:flex;gap:12px;margin:18px 0}
      .stat{flex:1;padding:14px;background:#f1edfa;border-radius:10px}.label{font-size:11px;color:#667085}
      .value{font-size:20px;font-weight:bold;margin-top:5px}table{width:100%;border-collapse:collapse;margin-top:18px}
      th,td{text-align:left;padding:9px;border-bottom:1px solid #e4e7ec}th{background:#f1edfa}
    </style></head><body><h1>Riwayat Sensor Bengkel</h1>
      <div class="meta">${escapeHtml(selectedSensor.name)} · ${escapeHtml(currentPeriod.label)} · ${periodRecords.length} rekaman</div>
      <div class="stats"><div class="stat"><div class="label">RATA-RATA</div><div class="value">${average?.toFixed(1)} ${selectedSensor.unit}</div></div>
      <div class="stat"><div class="label">PUNCAK</div><div class="value">${peakValue} ${selectedSensor.unit}</div></div>
      <div class="stat"><div class="label">TERENDAH</div><div class="value">${lowestValue} ${selectedSensor.unit}</div></div></div>
      <table><thead><tr><th>Waktu</th><th>Pembacaan</th></tr></thead><tbody>${rows}</tbody></table>
    </body></html>`;

    if (Platform.OS === 'web') {
      await Print.printToFileAsync({ html });
      return;
    }

    const { uri } = await Print.printToFileAsync({ html });
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Ekspor riwayat PDF' });
  };

  const handleExport = async (format: 'csv' | 'pdf') => {
    setExporting(true);
    try {
      if (format === 'csv') await exportCsv();
      else await exportPdf();
    } catch (error) {
      console.error(`Gagal mengekspor riwayat ${format.toUpperCase()}:`, error);
    } finally {
      setExporting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headingRow}>
        <View style={styles.headingIcon}><TrendingUp size={23} color="#C3A7FF" /></View>
        <View style={styles.headingText}>
          <Text style={styles.heading}>Riwayat Kualitas Udara</Text>
          <Text style={styles.subtitle}>Pantau perubahan sensor dari waktu ke waktu.</Text>
        </View>
      </View>

      <View style={styles.periodRow}>
        {PERIODS.map((item) => (
          <TouchableOpacity key={item.key} onPress={() => setPeriod(item.key)} style={[styles.periodButton, period === item.key && styles.periodButtonActive]}>
            <Text style={[styles.periodText, period === item.key && styles.periodTextActive]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.sectionLabel}>PARAMETER SENSOR</Text>
      <View style={styles.sensorChips}>
        {sensors.map((sensor) => (
          <TouchableOpacity key={sensor.key} onPress={() => setSelectedSensorKey(sensor.key)} style={[styles.sensorChip, selectedSensorKey === sensor.key && styles.sensorChipActive]}>
            <Text style={[styles.sensorChipText, selectedSensorKey === sensor.key && styles.sensorChipTextActive]}>{sensor.name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.chartCard}>
        <View style={styles.cardHeadingRow}>
          <View>
            <Text style={styles.cardTitle}>Tren {selectedSensor.name}</Text>
            <Text style={styles.cardSubtitle}>{currentPeriod.label} terakhir · {selectedSensor.unit}</Text>
          </View>
          <View style={styles.chartIcon}><Activity size={19} color="#C3A7FF" /></View>
        </View>
        {chartValues.length > 0 ? (
          <View style={styles.chartArea}>
            <Svg width="100%" height={174} viewBox="0 0 320 174" preserveAspectRatio="none">
              {[26, 65, 104, 144].map((y) => <Line key={y} x1={8} y1={y} x2={312} y2={y} stroke="rgba(199, 211, 233, 0.12)" strokeWidth={1} />)}
              {chartValues.length > 1 && <Polyline points={chartPoints} fill="none" stroke="#B99AF5" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />}
              {chartValues.map((value, index) => {
                const x = chartValues.length <= 1 ? 160 : 10 + (index / (chartValues.length - 1)) * 300;
                const y = 144 - ((value - chartMin) / chartRange) * 118;
                return <Circle key={`${chartRecords[index].timestamp}-${index}`} cx={x} cy={y} r={3.5} fill="#D8C7FF" />;
              })}
            </Svg>
            <View style={styles.chartAxisRow}>
              <Text style={styles.axisText}>{formatTime(chartRecords[0].timestamp)}</Text>
              <Text style={styles.axisText}>{formatTime(chartRecords[chartRecords.length - 1].timestamp)}</Text>
            </View>
          </View>
        ) : (
          <View style={styles.emptyChart}>
            <CalendarDays size={25} color="#AFA2D8" />
            <Text style={styles.emptyTitle}>Belum ada rekaman periode ini</Text>
            <Text style={styles.emptyText}>Data MQTT akan dicatat otomatis saat perangkat mengirim pembacaan.</Text>
          </View>
        )}
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>RATA-RATA</Text>
          <Text style={styles.statValue}>{average === null ? '--' : average.toFixed(1)}</Text>
          <Text style={styles.statUnit}>{selectedSensor.unit}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>PUNCAK</Text>
          <Text style={styles.statValue}>{peakValue === null ? '--' : peakValue}</Text>
          <Text style={styles.statUnit}>{peakRecord ? formatTime(peakRecord.timestamp) : selectedSensor.unit}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>TERENDAH</Text>
          <Text style={styles.statValue}>{lowestValue === null ? '--' : lowestValue}</Text>
          <Text style={styles.statUnit}>{selectedSensor.unit}</Text>
        </View>
      </View>

      <View style={styles.logHeader}>
        <View>
          <Text style={styles.sectionTitle}>Log Rekaman</Text>
          <Text style={styles.cardSubtitle}>{periodRecords.length} titik data pada rentang ini</Text>
        </View>
        <View style={styles.exportRow}>
          <TouchableOpacity disabled={!periodRecords.length || exporting} onPress={() => void handleExport('csv')} style={styles.exportButton}>
            <Download size={15} color="#D7C6FF" />
            <Text style={styles.exportText}>CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity disabled={!periodRecords.length || exporting} onPress={() => void handleExport('pdf')} style={styles.exportButton}>
            <FileText size={15} color="#D7C6FF" />
            <Text style={styles.exportText}>PDF</Text>
          </TouchableOpacity>
        </View>
      </View>

      {periodRecords.slice().reverse().slice(0, 8).map((record) => (
        <View key={record.timestamp} style={styles.logRow}>
          <View style={styles.logIcon}><Activity size={17} color="#B99AF5" /></View>
          <View style={styles.logTextBlock}>
            <Text style={styles.logTime}>{formatTime(record.timestamp)}</Text>
            <Text style={styles.logSensor}>{selectedSensor.name}</Text>
          </View>
          <Text style={styles.logValue}>{record.readings[selectedSensor.key]} <Text style={styles.logUnit}>{selectedSensor.unit}</Text></Text>
        </View>
      ))}

      <View style={styles.storageNote}>
        <Text style={styles.storageNoteText}>Riwayat dicatat di perangkat ini setiap 5 menit saat data MQTT diterima.</Text>
      </View>
    </View>
  );
}

const styles = {
  container: { gap: 14, paddingBottom: 20 },
  headingRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, marginBottom: 2 },
  headingIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: 'rgba(181, 154, 239, 0.18)', alignItems: 'center' as const, justifyContent: 'center' as const },
  headingText: { flex: 1 },
  heading: { color: '#FFF', fontSize: 20, fontWeight: '700' as const },
  subtitle: { color: '#D8D0F1', fontSize: 12, marginTop: 3 },
  periodRow: { flexDirection: 'row' as const, gap: 8, padding: 4, borderRadius: 14, backgroundColor: 'rgba(11, 23, 51, 0.62)' },
  periodButton: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, minHeight: 38, borderRadius: 10 },
  periodButtonActive: { backgroundColor: '#A88CE3' },
  periodText: { color: '#B9C5DC', fontSize: 12, fontWeight: '600' as const },
  periodTextActive: { color: '#FFF' },
  sectionLabel: { color: '#D3C9ED', fontSize: 10, fontWeight: '700' as const, letterSpacing: 1, marginTop: 1 },
  sensorChips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7 },
  sensorChip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 18, backgroundColor: 'rgba(13, 27, 57, 0.78)', borderWidth: 1, borderColor: 'rgba(181, 154, 239, 0.12)' },
  sensorChipActive: { backgroundColor: 'rgba(168, 140, 227, 0.26)', borderColor: '#A88CE3' },
  sensorChipText: { color: '#C1CBE0', fontSize: 11 },
  sensorChipTextActive: { color: '#FFF', fontWeight: '700' as const },
  chartCard: { padding: 15, borderRadius: 18, backgroundColor: 'rgba(13, 27, 57, 0.9)', borderWidth: 1, borderColor: 'rgba(181, 154, 239, 0.18)' },
  cardHeadingRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const },
  cardTitle: { color: '#FFF', fontSize: 15, fontWeight: '700' as const },
  cardSubtitle: { color: '#AEBBD3', fontSize: 11, marginTop: 4 },
  chartIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(181, 154, 239, 0.16)', alignItems: 'center' as const, justifyContent: 'center' as const },
  chartArea: { marginTop: 15 },
  chartAxisRow: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, marginTop: 4 },
  axisText: { color: '#8F9EB8', fontSize: 9 },
  emptyChart: { minHeight: 174, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 18, gap: 8 },
  emptyTitle: { color: '#E9E4F7', fontSize: 13, fontWeight: '700' as const, textAlign: 'center' as const },
  emptyText: { color: '#AEBBD3', fontSize: 11, textAlign: 'center' as const, lineHeight: 17 },
  statsRow: { flexDirection: 'row' as const, gap: 8 },
  statCard: { flex: 1, minHeight: 91, padding: 11, borderRadius: 15, backgroundColor: 'rgba(18, 35, 69, 0.94)', borderWidth: 1, borderColor: 'rgba(181, 154, 239, 0.16)' },
  statLabel: { color: '#AEBBD3', fontSize: 9, fontWeight: '700' as const, letterSpacing: 0.5 },
  statValue: { color: '#FFF', fontSize: 19, fontWeight: '800' as const, marginTop: 8 },
  statUnit: { color: '#C8B7ED', fontSize: 9, marginTop: 3 },
  logHeader: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const, gap: 8, marginTop: 3 },
  sectionTitle: { color: '#FFF', fontSize: 17, fontWeight: '700' as const },
  exportRow: { flexDirection: 'row' as const, gap: 6 },
  exportButton: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(168, 140, 227, 0.2)', borderWidth: 1, borderColor: 'rgba(181, 154, 239, 0.28)' },
  exportText: { color: '#E4DAFF', fontSize: 10, fontWeight: '700' as const },
  logRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, padding: 12, borderRadius: 14, backgroundColor: 'rgba(13, 27, 57, 0.78)', borderWidth: 1, borderColor: 'rgba(181, 154, 239, 0.12)' },
  logIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: 'rgba(181, 154, 239, 0.14)', alignItems: 'center' as const, justifyContent: 'center' as const },
  logTextBlock: { flex: 1 },
  logTime: { color: '#FFF', fontSize: 12, fontWeight: '600' as const },
  logSensor: { color: '#9EADC8', fontSize: 10, marginTop: 3 },
  logValue: { color: '#E3D8FF', fontSize: 13, fontWeight: '700' as const },
  logUnit: { color: '#B1A2D7', fontSize: 10, fontWeight: '500' as const },
  storageNote: { paddingHorizontal: 3, paddingBottom: 3 },
  storageNoteText: { color: '#A8B4CB', fontSize: 10, lineHeight: 15 },
};
