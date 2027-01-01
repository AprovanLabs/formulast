import type { ViewProps } from 'formulast/ui';
import { sensorSize } from '../_shared/camera';
import { Shown } from '../_shared/view';

export default function View({ inputs: i, outputs, spec }: ViewProps) {
  const results = <Shown spec={spec} outputs={outputs} />;
  if (i.factor !== null && i.factor !== undefined) return results;
  const { w, h } = sensorSize({
    sensor: i.sensor,
    sensorWidth: i.sensorWidth ?? null,
    sensorHeight: i.sensorHeight ?? null,
  });
  const k = Math.min(260 / Math.max(w, 36), 170 / Math.max(h, 24));
  const box = (bw: number, bh: number) => ({
    x: 140 - (bw * k) / 2,
    y: 90 - (bh * k) / 2,
    width: bw * k,
    height: bh * k,
  });
  return (
    <>
      {results}
      <svg
        viewBox="0 0 280 205"
        role="img"
        aria-label="Sensor size compared with full frame"
        style={{ width: '100%', maxWidth: 320 }}
      >
        <rect {...box(w, h)} fill="#d4d4d8" stroke="#18181b" />
        <rect {...box(36, 24)} fill="none" stroke="#52525b" strokeDasharray="5 4" />
        <text x={140} y={198} textAnchor="middle" fontSize={12} fill="#52525b">
          Dashed outline: full frame
        </text>
      </svg>
    </>
  );
}
