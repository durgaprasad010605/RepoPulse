import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import React from "react";
import { useReducedMotion } from "framer-motion";
export default function Chart({ title, rows, line = false }) {
  line = line && rows.length > 1;
  const ChartType = line ? AreaChart : BarChart,
    Series = line ? Area : Bar;
  const reduced = useReducedMotion();
  return (
    <section className="panel">
      <h3>{title}</h3>
      {rows.length ? (
        <ResponsiveContainer width="100%" height={210}>
          <ChartType data={rows} margin={{ top: 24, right: 12 }}>
            <CartesianGrid vertical={false} stroke="#22372d26" />
            <XAxis dataKey="name" fontSize={11} stroke="#556660" />
            <YAxis width={35} allowDecimals={false} stroke="#556660" />
            <Tooltip
              contentStyle={{ background: "#fffdf5", borderRadius: 12 }}
              cursor={{ fill: "#304c4022" }}
            />
            <Series
              dataKey="value"
              name={title}
              stroke="#164337"
              fill={line ? "#78998755" : "#e85530"}
              radius={6}
              maxBarSize={42}
              animationDuration={340}
              isAnimationActive={!reduced && rows.length < 120}
            />
          </ChartType>
        </ResponsiveContainer>
      ) : (
        <p className="py-8">
          No observations yet. Refresh a repository to capture data.
        </p>
      )}
    </section>
  );
}
