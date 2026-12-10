'use client';

import { createElement } from 'react';
import dynamic from 'next/dynamic';

export { ChartCard } from './ChartCard.jsx';

const ChartSkeleton = () =>
  createElement('div', {
    className: 'h-64 w-full animate-pulse rounded bg-surface-subtle',
    'aria-hidden': 'true',
  });

export const TrendLineChart = dynamic(
  () => import('./RechartsCharts.jsx').then(mod => mod.TrendLineChart),
  { ssr: false, loading: ChartSkeleton }
);

export const DistributionBarChart = dynamic(
  () => import('./RechartsCharts.jsx').then(mod => mod.DistributionBarChart),
  { ssr: false, loading: ChartSkeleton }
);
