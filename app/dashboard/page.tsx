"use client";
import DashboardView from '../../components/DashboardView';
import { useDashboardContext } from '../../DashboardContext';
import { useRouter } from 'next/navigation';
import { DashboardOverviewSkeleton } from '../../components/Skeleton';

export default function DashboardPage() {
  const ctx = useDashboardContext();
  const router = useRouter();

  const handleNavigateToTab = (tab: string) => {
    router.push(`/dashboard/${tab}`);
  };

  const handleOpenQuickAddOn = () => {
    router.push('/dashboard/addons');
  };

  if (ctx?.isLoading) {
    return <DashboardOverviewSkeleton />;
  }

  return (
    <DashboardView 
      {...ctx} 
      onNavigateToTab={handleNavigateToTab}
      onOpenQuickAddOn={handleOpenQuickAddOn}
    />
  );
}
