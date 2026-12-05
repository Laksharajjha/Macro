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
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const canvasW = isPortrait ? 900 : 1560;
  const canvasH = isPortrait ? 1040 : 580;
  const nodeW = isPortrait ? 400 : 300;
  const nodeH = isPortrait ? 144 : 150;

  const nodePositions = useMemo(() => {
    const n = scene.nodes.length;
    const map = new Map<string, Point>();
    if (n === 0) return map;

    if (isPortrait) {
      const marginY = 120;
      const usableH = canvasH - marginY * 2;
      scene.nodes.forEach((node, idx) => {
        const y = n === 1 ? canvasH / 2 : marginY + (idx / (n - 1)) * usableH;
        const xOffset = n >= 3 ? (idx % 2 === 0 ? -95 : 95) : 0;
        map.set(node.id, { x: canvasW / 2 + xOffset, y });
      });
    } else if (n <= 4) {
      const marginX = 190;
      const usableW = canvasW - marginX * 2;
      scene.nodes.forEach((node, idx) => {
        const x = n === 1 ? canvasW / 2 : marginX + (idx / (n - 1)) * usableW;
        const yOffset = n >= 3 ? (idx % 2 === 0 ? -48 : 48) : 0;
        map.set(node.id, { x, y: canvasH / 2 + yOffset });
      });
    } else {
      const cols = Math.ceil(n / 2);
      const marginX = 180;
      const usableW = canvasW - marginX * 2;
      scene.nodes.forEach((node, idx) => {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const x = cols === 1 ? canvasW / 2 : marginX + (col / (cols - 1)) * usableW;
        const y = row === 0 ? 150 : canvasH - 150;
        map.set(node.id, { x, y });
      });
    }
    return map;
  }, [scene.nodes, isPortrait, canvasW, canvasH]);

  const edgeDrawProgress = interpolate(frame, [10, 50], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const titleOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 140 : 72,
        paddingBottom: isPortrait ? 240 : 130,
        paddingLeft: isPortrait ? 48 : 110,
        paddingRight: isPortrait ? 48 : 110,
        display: "flex",
        flexDirection: "column",
      }}
    >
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
            fontSize: isPortrait ? 42 : 48,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.title}
        </h2>
      </div>

      <div
        style={{
          ...CARD_STYLE,
          backgroundColor: "rgba(17, 22, 34, 0.86)",
          backdropFilter: "blur(14px)",
          willChange: "transform, opacity",
          transform: "translateZ(0)",
          flex: 1,
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <div style={{ position: "relative", width: canvasW, height: canvasH }}>
          <svg
            width={canvasW}
            height={canvasH}
            viewBox={`0 0 ${canvasW} ${canvasH}`}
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
              const verticalFlow = isPortrait || Math.abs(dx) < nodeW * 0.6;

              let start: Point;
              let end: Point;
              let c1: Point;
              let c2: Point;

              if (verticalFlow) {
                const goingDown = dy >= 0;
                start = {
                  x: fromPt.x,
                  y: fromPt.y + (goingDown ? nodeH / 2 : -nodeH / 2),
                };
                end = {
                  x: toPt.x,
                  y: toPt.y + (goingDown ? -nodeH / 2 : nodeH / 2),
                };
                const ctrlY = Math.max(70, Math.abs(end.y - start.y) * 0.45);
                c1 = { x: start.x, y: start.y + (goingDown ? ctrlY : -ctrlY) };
                c2 = { x: end.x, y: end.y + (goingDown ? -ctrlY : ctrlY) };
              } else {
                const goingRight = dx >= 0;
                start = {
                  x: fromPt.x + (goingRight ? nodeW / 2 : -nodeW / 2),
                  y: fromPt.y,
                };
                end = {
                  x: toPt.x + (goingRight ? -nodeW / 2 : nodeW / 2),
                  y: toPt.y,
                };
                const ctrlX = Math.max(80, Math.abs(end.x - start.x) * 0.45);
                c1 = { x: start.x + (goingRight ? ctrlX : -ctrlX), y: start.y };
                c2 = { x: end.x + (goingRight ? -ctrlX : ctrlX), y: end.y };
              }

              const d = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
              const evolved = evolvePath(edgeDrawProgress, d);

              // Glowing particle streak (head + 3 trailing particles)
              const pulseT = ((frame * 0.022 + idx * 0.35) % 1 + 1) % 1;
              const streakOffsets = [0, -0.04, -0.08, -0.12];
              const midPt = cubicBezierPoint(start, c1, c2, end, 0.5);

              // Directional impact pulse at target node when particle arrives
              const impactPhase = pulseT > 0.88 ? (pulseT - 0.88) / 0.12 : 0;

              const labelOpacity = interpolate(edgeDrawProgress, [0.45, 1], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              });

              const pillW = Math.max(128, edge.flow_label.length * 11 + 32);

              return (
                <g key={`edge-${idx}`}>
                  {/* Neon pipeline outer glow */}
                  <path
                    d={d}
                    fill="none"
                    stroke={hexToRgba(color, 0.2)}
                    strokeWidth={10}
                    strokeLinecap="round"
                  />
                  {/* Main neon stroke */}
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeDasharray={evolved.strokeDasharray}
                    strokeDashoffset={evolved.strokeDashoffset}
                  />
                  {/* Particle streak */}
                  {edgeDrawProgress > 0.3 &&
                    streakOffsets.map((off, sIdx) => {
                      const t = (pulseT + off + 1) % 1;
                      const pt = cubicBezierPoint(start, c1, c2, end, t);
                      const r = 7 - sIdx * 1.4;
                      const op = 1 - sIdx * 0.24;
                      return (
                        <circle
                          key={`p-${sIdx}`}
                          cx={pt.x}
                          cy={pt.y}
                          r={r}
                          fill={sIdx === 0 ? "#FFFFFF" : color}
                          opacity={op}
                          filter="url(#pulse-glow)"
                        />
                      );
                    })}
                  {/* Directional impact pulse */}
                  {impactPhase > 0 && (
                    <circle
                      cx={end.x}
                      cy={end.y}
                      r={10 + impactPhase * 22}
                      fill="none"
                      stroke={color}
                      strokeWidth={2.5}
                      opacity={1 - impactPhase}
                    />
                  )}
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
                      stroke={hexToRgba(color, 0.65)}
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

          {scene.nodes.map((node, idx) => {
            const pos = nodePositions.get(node.id);
            if (!pos) return null;

            const pop = spring({
              fps,
              frame: Math.max(0, frame - idx * 6),
              config: { damping: 15, stiffness: 140, mass: 0.78 },
            });

            const incomingEdge = scene.edges.find((e) => e.to === node.id);
            const isNegTarget = incomingEdge?.is_negative ?? false;
            const nodeAccent = isNegTarget ? COLORS.crimson : COLORS.cyan;

            return (
              <div
                key={node.id}
                style={{
                  ...CARD_STYLE,
                  backgroundColor: "rgba(22, 29, 45, 0.94)",
                  borderColor: hexToRgba(nodeAccent, 0.32),
                  position: "absolute",
                  left: pos.x - nodeW / 2,
                  top: pos.y - nodeH / 2,
                  width: nodeW,
                  height: nodeH,
                  padding: "18px 22px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  transform: `scale(${interpolate(pop, [0, 1], [0.85, 1])})`,
                  opacity: interpolate(pop, [0, 1], [0, 1]),
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      fontFamily: FONTS.sans,
                      fontWeight: 700,
                      fontSize: 22,
                      color: COLORS.textPrimary,
                      lineHeight: 1.2,
                    }}
                  >
                    {node.label}
                  </div>
                  <span
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      backgroundColor: nodeAccent,
                      boxShadow: `0 0 10px ${nodeAccent}`,
                      flexShrink: 0,
                    }}
                  />
                </div>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: 28,
                    color: nodeAccent,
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
