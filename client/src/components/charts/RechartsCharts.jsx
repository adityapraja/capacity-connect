'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const CHART_PALETTE = ['#2e3a2f', '#5c3822', '#6e7a67', '#9a5b13', '#61564a'];

export function TrendLineChart({
  data = [],
  xKey = 'label',
  series = [{ key: 'value', name: 'Value' }],
  height = 260,
}) {
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#d7cbbb" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12, fill: '#61564a' }} />
          <YAxis tick={{ fontSize: 12, fill: '#61564a' }} />
          <Tooltip />
          <Legend />
          {series.map((item, idx) => (
            <Line
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.name}
              stroke={item.color || CHART_PALETTE[idx % CHART_PALETTE.length]}
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DistributionBarChart({
  data = [],
  xKey = 'label',
  series = [{ key: 'value', name: 'Count' }],
  height = 260,
}) {
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#d7cbbb" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12, fill: '#61564a' }} />
          <YAxis tick={{ fontSize: 12, fill: '#61564a' }} />
          <Tooltip />
          <Legend />
          {series.map((item, idx) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              name={item.name}
              fill={item.color || CHART_PALETTE[idx % CHART_PALETTE.length]}
              radius={[4, 4, 0, 0]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
