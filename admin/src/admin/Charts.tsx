import { useState } from 'react';

import { categoryName, formatWeek } from '../format';
import type { CategoryUse, Week } from './api';

/** One series of weekly counts as columns, with a tooltip on hover and a table to switch to. */
export function WeeklyBars({ title, weeks, unit }: { title: string; weeks: Week[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(1, ...weeks.map((week) => week.count));
  const width = 560;
  const height = 180;
  const top = 12;
  const bottom = 24;
  const plot = height - top - bottom;
  const slot = width / Math.max(1, weeks.length);
  const bar = Math.min(28, slot - 8);
  const hovered = hover === null ? undefined : weeks[hover];

  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        <button className="link small" onClick={() => setAsTable(!asTable)}>{asTable ? 'Chart' : 'Table'}</button>
      </div>
      {asTable ? (
        <table className="table compact">
          <thead><tr><th>Week of</th><th className="num">{unit}</th></tr></thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.week}><td>{formatWeek(week.week)}</td><td className="num">{week.count}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="chart">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
            <line x1={0} x2={width} y1={top + plot} y2={top + plot} className="axis" />
            <text x={0} y={top - 2} className="tick">{max}</text>
            {weeks.map((week, index) => {
              const h = (week.count / max) * plot;
              const x = index * slot + (slot - bar) / 2;
              const y = top + plot - h;
              return (
                <g key={week.week} onMouseEnter={() => setHover(index)}>
                  <rect x={index * slot} y={0} width={slot} height={height} fill="transparent" />
                  {week.count > 0 && (
                    <path
                      className={hover === index ? 'bar hot' : 'bar'}
                      d={`M${x},${top + plot} V${y + Math.min(4, h)} Q${x},${y} ${x + Math.min(4, h)},${y} H${x + bar - Math.min(4, h)} Q${x + bar},${y} ${x + bar},${y + Math.min(4, h)} V${top + plot} Z`}
                    />
                  )}
                  {(index % 3 === 0 || index === weeks.length - 1) && (
                    <text x={index * slot + slot / 2} y={height - 6} className="tick" textAnchor="middle">
                      {formatWeek(week.week)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {hovered && hover !== null && (
            <div className="tooltip" style={{ left: `${((hover + 0.5) / weeks.length) * 100}%` }}>
              <div className="muted">Week of {formatWeek(hovered.week)}</div>
              <strong>{hovered.count}</strong> {unit.toLowerCase()}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Garments per category across everyone, longest first. Plain HTML bars with the numbers beside them. */
export function CategoryBars({ categories }: { categories: CategoryUse[] }) {
  const max = Math.max(1, ...categories.map((item) => item.garments));
  return (
    <section className="card">
      <div className="card-head"><h2>Categories in use</h2></div>
      {categories.length === 0 ? (
        <p className="muted">No clothes added yet.</p>
      ) : (
        <div className="hbars">
          {categories.map((item) => (
            <div className="hbar" key={item.category} title={`${item.garments} garments, ${item.users} people`}>
              <span className="hbar-label">{categoryName(item.category)}</span>
              <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(item.garments / max) * 100}%` }} /></span>
              <span className="hbar-value">{item.garments} <span className="muted">· {item.users} {item.users === 1 ? 'person' : 'people'}</span></span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
