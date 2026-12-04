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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '../index.js';

const CHART_PALETTE = ['#2563eb', '#059669', '#d97706', '#dc2626', '#475569'];

export function ChartCard({
  title,
  description,
  loading = false,
  error = null,
  isEmpty = false,
  emptyTitle = 'No data available',
  emptyDescription = 'There is no data for the selected range.',
  actions,
  children,
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {actions}
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-64 w-full" aria-label={`Loading ${title}`} />
        ) : error ? (
          <div
            role="alert"
            className="flex h-64 items-center justify-center rounded-control border border-danger-100 bg-danger-50 p-4 text-sm text-danger-700"
          >
            {typeof error === 'string' ? error : error?.message || 'Failed to load chart data.'}
          </div>
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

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
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12, fill: '#475569' }} />
          <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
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
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey={xKey} tick={{ fontSize: 12, fill: '#475569' }} />
          <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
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
