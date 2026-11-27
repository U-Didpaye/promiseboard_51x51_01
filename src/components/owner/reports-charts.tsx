"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ReportsCharts({
  statusData,
  categoryData,
}: {
  statusData: Array<{ name: string; count: number }>;
  categoryData: Array<{ name: string; count: number }>;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Repairs by Status</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={statusData}
              margin={{ top: 8, right: 12, left: -16, bottom: 24 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E3EAE5" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: "#718078" }}
                interval={0}
                angle={-25}
                textAnchor="end"
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#718078" }}
              />
              <Tooltip />
              <Bar dataKey="count" fill="#176B4A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Repairs by Device Category</CardTitle>
        </CardHeader>
        <CardContent className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={categoryData}
              margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E3EAE5" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#718078" }} />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#718078" }}
              />
              <Tooltip />
              <Bar dataKey="count" fill="#20A568" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
