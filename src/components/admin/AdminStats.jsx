import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, TrendingUp, Database, Clock } from "lucide-react";

export default function AdminStats({ lookups, onStatClick }) {
  // Filter to only ACTIVE (non-deleted) records
  const activeLookups = lookups.filter(l => !l.deletedAt);
  
  const totalLookups = activeLookups.length;
  const uniqueUsers = new Set(activeLookups.map(l => l.createdBy)).size;
  
  // Active Flags = records with status red/yellow OR result FLAGGED (not deleted)
  const activeFlagsCount = activeLookups.filter(l => 
    l.status === 'red' || l.status === 'yellow' || l.result === 'FLAGGED'
  ).length;

  // Get active lookups from last 24 hours
  const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentLookups = activeLookups.filter(l => new Date(l.created_date) > last24Hours).length;

  const stats = [
    {
      title: "Active Flags",
      value: activeFlagsCount,
      icon: Database,
      color: "from-blue-500 to-blue-600",
      bgColor: "bg-blue-50",
      textColor: "text-blue-600",
      action: "activeFlags"
    },
    {
      title: "Active Users",
      value: uniqueUsers,
      icon: Users,
      color: "from-purple-500 to-purple-600",
      bgColor: "bg-purple-50",
      textColor: "text-purple-600",
      action: "activeUsers"
    },
    {
      title: "Last 24 Hours",
      value: recentLookups,
      icon: Clock,
      color: "from-orange-500 to-orange-600",
      bgColor: "bg-orange-50",
      textColor: "text-orange-600",
      action: "last24Hours"
    },
    {
      title: "Total Records",
      value: lookups.length,
      icon: TrendingUp,
      color: "from-red-500 to-red-600",
      bgColor: "bg-red-50",
      textColor: "text-red-600",
      action: "totalRecords"
    }
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
      {stats.map((stat, index) => (
        <Card 
          key={index} 
          className="border-none shadow-lg bg-white/90 backdrop-blur-sm overflow-hidden relative cursor-pointer hover:shadow-xl transition-all duration-200 hover:scale-[1.02]"
          onClick={() => onStatClick?.(stat.action)}
        >
          <div className={`absolute top-0 right-0 w-24 h-24 md:w-32 md:h-32 bg-gradient-to-br ${stat.color} opacity-5 rounded-full transform translate-x-8 -translate-y-8`} />
          <CardHeader className="pb-2 md:pb-3 p-3 md:p-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs md:text-sm font-medium text-gray-500">
                {stat.title}
              </CardTitle>
              <div className={`p-2 md:p-3 rounded-xl ${stat.bgColor}`}>
                <stat.icon className={`w-4 h-4 md:w-5 md:h-5 ${stat.textColor}`} />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-3 md:p-4 pt-0">
            <p className={`text-2xl md:text-3xl font-bold ${stat.textColor}`}>
              {stat.value}
            </p>
            <p className="text-xs text-gray-400 mt-1">Click to view details</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}