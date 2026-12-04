import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { evolvePath } from "@remotion/paths";
import type { EntityFlowScene as EntityFlowSceneType } from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface EntityFlowSceneProps {
  scene: EntityFlowSceneType;
}

interface Point {
  x: number;
  y: number;
}

const CANVAS_W = 1560;
const CANVAS_H = 580;
const NODE_W = 300;
const NODE_H = 148;

function cubicBezierPoint(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  t: number
): Point {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

export const EntityFlowScene: React.FC<EntityFlowSceneProps> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const nodePositions = useMemo(() => {
    const n = scene.nodes.length;
    const map = new Map<string, Point>();
    if (n === 0) return map;

    if (n <= 4) {
      const marginX = 190;
      const usableW = CANVAS_W - marginX * 2;
      scene.nodes.forEach((node, idx) => {
        const x = n === 1 ? CANVAS_W / 2 : marginX + (idx / (n - 1)) * usableW;
        // Slight vertical stagger for 3-4 nodes so flow labels have breathing room
        const yOffset = n >= 3 ? (idx % 2 === 0 ? -48 : 48) : 0;
        map.set(node.id, { x, y: CANVAS_H / 2 + yOffset });
      });
    } else {
      const cols = Math.ceil(n / 2);
      const marginX = 180;
      const usableW = CANVAS_W - marginX * 2;
      scene.nodes.forEach((node, idx) => {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const x = cols === 1 ? CANVAS_W / 2 : marginX + (col / (cols - 1)) * usableW;
        const y = row === 0 ? 150 : CANVAS_H - 150;
        map.set(node.id, { x, y });
      });
    }
    return map;
  }, [scene.nodes]);

  const edgeDrawProgress = interpolate(frame, [14, 58], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const titleOpacity = interpolate(frame, [0, 15], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        padding: "72px 110px 130px",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Title */}
      <div style={{ opacity: titleOpacity, marginBottom: 24 }}>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            color: COLORS.cyan,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          CAPITAL &amp; SYSTEM FLOW
        </div>
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: 48,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.title}
        </h2>
      </div>

      {/* Flow Graph Canvas */}
      <div
        style={{
          ...CARD_STYLE,
          flex: 1,
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <div style={{ position: "relative", width: CANVAS_W, height: CANVAS_H }}>
          {/* SVG Bezier Edges + Traveling Pulses */}
          <svg
            width={CANVAS_W}
            height={CANVAS_H}
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            style={{ position: "absolute", inset: 0, overflow: "visible" }}
          >
            <defs>
              <filter id="pulse-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {scene.edges.map((edge, idx) => {
              const fromPt = nodePositions.get(edge.from);
              const toPt = nodePositions.get(edge.to);
              if (!fromPt || !toPt) return null;

              const color = edge.is_negative ? COLORS.crimson : COLORS.cyan;
              const dx = toPt.x - fromPt.x;
              const dy = toPt.y - fromPt.y;
              const goingRight = dx >= 0;

              const start: Point = {
                x: fromPt.x + (goingRight ? NODE_W / 2 : -NODE_W / 2),
                y: fromPt.y,
              };
              const end: Point = {
                x: toPt.x + (goingRight ? -NODE_W / 2 : NODE_W / 2),
                y: toPt.y,
              };

              // Fallback if nodes are vertically stacked
              if (Math.abs(dx) < NODE_W * 0.6) {
                start.x = fromPt.x;
                start.y = fromPt.y + (dy >= 0 ? NODE_H / 2 : -NODE_H / 2);
                end.x = toPt.x;
                end.y = toPt.y + (dy >= 0 ? -NODE_H / 2 : NODE_H / 2);
              }

              const ctrlOffset = Math.max(80, Math.abs(end.x - start.x) * 0.45);
              const c1: Point = {
                x: start.x + (goingRight ? ctrlOffset : -ctrlOffset),
                y: start.y,
              };
              const c2: Point = {
                x: end.x + (goingRight ? -ctrlOffset : ctrlOffset),
                y: end.y,
              };

              const d = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
              const evolved = evolvePath(edgeDrawProgress, d);

              // Traveling directional light pulse
              const pulseT = ((frame * 0.018 + idx * 0.35) % 1 + 1) % 1;
              const pulsePt = cubicBezierPoint(start, c1, c2, end, pulseT);
              const midPt = cubicBezierPoint(start, c1, c2, end, 0.5);

              const labelOpacity = interpolate(edgeDrawProgress, [0.5, 1], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              });

              const pillW = Math.max(120, edge.flow_label.length * 11 + 28);

              return (
                <g key={`edge-${idx}`}>
                  {/* Subtle base track */}
                  <path
                    d={d}
                    fill="none"
                    stroke={hexToRgba(color, 0.16)}
                    strokeWidth={3}
                  />
                  {/* Animated main stroke */}
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeDasharray={evolved.strokeDasharray}
                    strokeDashoffset={evolved.strokeDashoffset}
                  />
                  {/* Traveling pulse */}
                  {edgeDrawProgress > 0.35 && (
                    <circle
                      cx={pulsePt.x}
                      cy={pulsePt.y}
                      r={7}
                      fill={color}
                      filter="url(#pulse-glow)"
                    />
                  )}
                  {/* Flow label pill */}
                  <g
                    transform={`translate(${midPt.x}, ${midPt.y})`}
                    opacity={labelOpacity}
                  >
                    <rect
                      x={-pillW / 2}
                      y={-18}
                      width={pillW}
                      height={36}
                      rx={18}
                      fill={COLORS.cardSurfaceElevated}
                      stroke={hexToRgba(color, 0.55)}
                      strokeWidth={1.5}
                    />
                    <text
                      x={0}
                      y={6}
                      textAnchor="middle"
                      fill={color}
                      fontFamily={FONTS.mono}
                      fontSize={16}
                      fontWeight={700}
                    >
                      {edge.flow_label}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Entity Node Cards */}
          {scene.nodes.map((node, idx) => {
            const pos = nodePositions.get(node.id);
            if (!pos) return null;

            const pop = spring({
              fps,
              frame: Math.max(0, frame - idx * 6),
              config: { damping: 16, stiffness: 130, mass: 0.8 },
            });

            return (
              <div
                key={node.id}
                style={{
                  ...CARD_STYLE,
                  backgroundColor: COLORS.cardSurfaceElevated,
                  position: "absolute",
                  left: pos.x - NODE_W / 2,
                  top: pos.y - NODE_H / 2,
                  width: NODE_W,
                  height: NODE_H,
                  padding: "22px 24px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  transform: `scale(${interpolate(pop, [0, 1], [0.85, 1])})`,
                  opacity: interpolate(pop, [0, 1], [0, 1]),
                }}
              >
                <div
                  style={{
                    fontFamily: FONTS.sans,
                    fontWeight: 700,
                    fontSize: 24,
                    color: COLORS.textPrimary,
                    lineHeight: 1.2,
                  }}
                >
                  {node.label}
                </div>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: 30,
                    color: COLORS.cyan,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {node.metric}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
