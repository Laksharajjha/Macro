import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { evolvePath } from "@remotion/paths";
import type { NodeFlowDiagramScene, VisualTheme } from "../types/storyboard";
import { COLORS, FONTS, getThemePalette, hexToRgba } from "../theme";

interface NodeFlowDiagramProps {
  scene: NodeFlowDiagramScene;
  visualTheme?: VisualTheme;
}

interface Point {
  x: number;
  y: number;
}

function cubicBezierPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

export const NodeFlowDiagram: React.FC<NodeFlowDiagramProps> = ({
  scene,
  visualTheme = "broadcast_doc",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const palette = getThemePalette(visualTheme, scene.accent_color);

  // 4-layer staggered choreography (0, 3, 6, 9)
  const layer0 = spring({ fps, frame, config: { damping: 14, stiffness: 185, mass: 0.7 } });
  const layer1 = spring({ fps, frame: Math.max(0, frame - 3), config: { damping: 13, stiffness: 195, mass: 0.7 } });
  const layer2 = spring({ fps, frame: Math.max(0, frame - 6), config: { damping: 14, stiffness: 180, mass: 0.75 } });

  const canvasW = isPortrait ? 920 : 1520;
  const canvasH = isPortrait ? 920 : 540;
  const nodeW = isPortrait ? 440 : 320;
  const nodeH = 156;

  const nodePositions = useMemo(() => {
    const n = scene.nodes.length;
    const map = new Map<string, Point>();
    if (n === 0) return map;

    if (isPortrait) {
      const marginY = 100;
      const usableH = canvasH - marginY * 2;
      scene.nodes.forEach((node, idx) => {
        const y = n === 1 ? canvasH / 2 : marginY + (idx / (n - 1)) * usableH;
        const xOffset = n >= 3 ? (idx % 2 === 0 ? -95 : 95) : 0;
        map.set(node.id, { x: canvasW / 2 + xOffset, y });
      });
    } else {
      const marginX = 190;
      const usableW = canvasW - marginX * 2;
      scene.nodes.forEach((node, idx) => {
        const x = n === 1 ? canvasW / 2 : marginX + (idx / (n - 1)) * usableW;
        const yOffset = n >= 3 ? (idx % 2 === 0 ? -55 : 55) : 0;
        map.set(node.id, { x, y: canvasH / 2 + yOffset });
      });
    }
    return map;
  }, [scene.nodes, isPortrait, canvasW, canvasH]);

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 320 : 120,
        paddingLeft: isPortrait ? 48 : 110,
        paddingRight: isPortrait ? 48 : 110,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 28,
      }}
    >
      <div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            color: scene.accent_color,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: 8,
            opacity: layer0,
            transform: `translate3d(0, ${interpolate(layer0, [0, 1], [-16, 0])}px, 0)`,
          }}
        >
          SYSTEM FLOW
        </div>
        <h2
          style={{
            fontFamily: palette.fontHeading,
            fontWeight: 800,
            fontSize: isPortrait ? 48 : 50,
            lineHeight: 1.12,
            color: palette.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
            opacity: layer1,
            transform: `translate3d(0, ${interpolate(layer1, [0, 1], [20, 0])}px, 0)`,
          }}
        >
          {scene.title}
        </h2>
        {scene.subtitle && (
          <p
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 500,
              fontSize: isPortrait ? 25 : 23,
              color: COLORS.textSecondary,
              margin: "8px 0 0",
              opacity: layer1,
            }}
          >
            {scene.subtitle}
          </p>
        )}
      </div>

      <div
        style={{
          borderRadius: 24,
          backgroundColor: palette.surface,
          border: `1.5px solid ${hexToRgba(palette.accent, 0.35)}`,
          boxShadow: palette.isLight ? "0 18px 44px rgba(0,0,0,0.12)" : "0 24px 64px rgba(0,0,0,0.72)",
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          padding: 16,
          opacity: layer2,
          transform: `scale(${interpolate(layer2, [0, 1], [0.95, 1])}) translate3d(0, 0, 0)`,
          willChange: "transform, opacity",
        }}
      >
        <div style={{ position: "relative", width: canvasW, height: canvasH }}>
          <svg
            width={canvasW}
            height={canvasH}
            viewBox={`0 0 ${canvasW} ${canvasH}`}
            style={{ position: "absolute", inset: 0, overflow: "visible" }}
          >
            {scene.edges.map((edge, idx) => {
              const fromPt = nodePositions.get(edge.from);
              const toPt = nodePositions.get(edge.to);
              if (!fromPt || !toPt) return null;

              const color = edge.is_negative ? COLORS.crimson : scene.accent_color;
              const dx = toPt.x - fromPt.x;
              const dy = toPt.y - fromPt.y;
              const verticalFlow = isPortrait || Math.abs(dx) < nodeW * 0.6;

              let start: Point;
              let end: Point;
              let c1: Point;
              let c2: Point;

              if (verticalFlow) {
                const down = dy >= 0;
                start = { x: fromPt.x, y: fromPt.y + (down ? nodeH / 2 : -nodeH / 2) };
                end = { x: toPt.x, y: toPt.y + (down ? -nodeH / 2 : nodeH / 2) };
                const ctrlY = Math.max(60, Math.abs(end.y - start.y) * 0.45);
                c1 = { x: start.x, y: start.y + (down ? ctrlY : -ctrlY) };
                c2 = { x: end.x, y: end.y + (down ? -ctrlY : ctrlY) };
              } else {
                const right = dx >= 0;
                start = { x: fromPt.x + (right ? nodeW / 2 : -nodeW / 2), y: fromPt.y };
                end = { x: toPt.x + (right ? -nodeW / 2 : nodeW / 2), y: toPt.y };
                const ctrlX = Math.max(70, Math.abs(end.x - start.x) * 0.45);
                c1 = { x: start.x + (right ? ctrlX : -ctrlX), y: start.y };
                c2 = { x: end.x + (right ? -ctrlX : ctrlX), y: end.y };
              }

              const d = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
              const edgeProgress = interpolate(frame, [9 + idx * 6, 32 + idx * 6], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              });
              const evolved = evolvePath(edgeProgress, d);

              // Continuous data packet traveling along Bezier curve
              const packetT = ((frame * 0.028 + idx * 0.35) % 1);
              const packetPt = cubicBezierPoint(start, c1, c2, end, packetT);
              const midPt = cubicBezierPoint(start, c1, c2, end, 0.5);

              return (
                <g key={`edge-${idx}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={hexToRgba(color, 0.16)}
                    strokeWidth={4}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeDasharray={evolved.strokeDasharray}
                    strokeDashoffset={evolved.strokeDashoffset}
                  />
                  {edgeProgress > 0.35 && (
                    <g>
                      <circle cx={packetPt.x} cy={packetPt.y} r={12} fill={hexToRgba(color, 0.25)} />
                      <circle cx={packetPt.x} cy={packetPt.y} r={6} fill="#FFFFFF" stroke={color} strokeWidth={2.5} />
                    </g>
                  )}
                  {edge.flow_label && edgeProgress > 0.55 && (
                    <g transform={`translate(${midPt.x}, ${midPt.y})`}>
                      <rect
                        x={-88}
                        y={-18}
                        width={176}
                        height={36}
                        rx={18}
                        fill="#0B0B0B"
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
                  )}
                </g>
              );
            })}
          </svg>

          {/* Sequential Node Pop-ins */}
          {scene.nodes.map((node, idx) => {
            const pt = nodePositions.get(node.id);
            if (!pt) return null;
            const nodeSpring = spring({
              fps,
              frame: Math.max(0, frame - (6 + idx * 5)),
              config: { damping: 12, stiffness: 200, mass: 0.7 },
            });
            return (
              <div
                key={node.id}
                style={{
                  position: "absolute",
                  left: pt.x - nodeW / 2,
                  top: pt.y - nodeH / 2,
                  width: nodeW,
                  height: nodeH,
                  borderRadius: 20,
                  backgroundColor: "#181D29",
                  border: `2px solid ${hexToRgba(scene.accent_color, 0.55)}`,
                  boxShadow: "0 14px 36px rgba(0,0,0,0.6)",
                  padding: "18px 24px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  alignItems: "center",
                  textAlign: "center",
                  gap: 8,
                  opacity: interpolate(nodeSpring, [0, 1], [0, 1]),
                  transform: `scale(${interpolate(nodeSpring, [0, 1], [0.82, 1])}) translate3d(0, 0, 0)`,
                }}
              >
                <div
                  style={{
                    fontFamily: FONTS.sans,
                    fontWeight: 800,
                    fontSize: isPortrait ? 30 : 28,
                    color: COLORS.textPrimary,
                    lineHeight: 1.15,
                  }}
                >
                  {node.label}
                </div>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 22 : 20,
                    color: scene.accent_color,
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
