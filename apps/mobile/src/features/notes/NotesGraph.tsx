import type { EnvironmentId, QuackNoteMeta } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react-native";
import { ScrollView, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Line, Text as SvgText } from "react-native-svg";

import { AppText as Text } from "../../components/ui/AppText";
import { useControlTheme } from "../../components/ui/useControlTheme";
import { NOTE_KIND_COLORS, NOTE_KIND_LABELS, type NoteKind } from "./noteKinds";
import {
  buildNotesGraph,
  graphNodeRadius,
  settleNotesGraph,
  type GraphNode,
} from "./notesGraphLayout";
import { useOpenNote } from "./notesState";

const PADDING = 40;
const LABELS_UP_TO = 60;
// Past LABELS_UP_TO nodes only hubs keep a label; pinch zoom reads the rest by tapping.
const HUB_DEGREE = 3;
const LEGEND: ReadonlyArray<NoteKind> = ["daily", "note", "papero", "private"];

function bounds(nodes: ReadonlyArray<GraphNode>) {
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  const minX = Math.min(...xs) - PADDING;
  const minY = Math.min(...ys) - PADDING;
  return {
    minX,
    minY,
    width: Math.max(...xs) + PADDING - minX,
    height: Math.max(...ys) + PADDING - minY,
  };
}

/** Grafo: notes and their [[links]], laid out once; pinch to zoom on iOS, tap a dot to open it. */
export function NotesGraph(props: {
  readonly environmentId: EnvironmentId;
  readonly index: ReadonlyMap<string, QuackNoteMeta>;
}) {
  const gt = useGT();
  const m = useMessages();
  const { colors } = useControlTheme();
  const window = useWindowDimensions();
  const openNote = useOpenNote(props.environmentId);
  const graph = settleNotesGraph(buildNotesGraph(props.index));
  if (graph.nodes.length === 0)
    return (
      <Text className="px-5 py-6 text-center text-sm text-foreground-muted">
        {gt("No notes yet.")}
      </Text>
    );
  const box = bounds(graph.nodes);
  const size = { width: window.width - 40, height: Math.max(320, window.height - 300) };
  const labels = graph.nodes.length <= LABELS_UP_TO;
  return (
    <View className="gap-3 px-5">
      <ScrollView
        style={size}
        className="rounded-2xl bg-subtle"
        maximumZoomScale={5}
        minimumZoomScale={1}
        centerContent
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
      >
        <Svg {...size} viewBox={`${box.minX} ${box.minY} ${box.width} ${box.height}`}>
          {graph.links.map(([a, b]) => (
            <Line
              key={`${a.id}>${b.id}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={colors["--color-border"]}
              strokeWidth={1}
            />
          ))}
          {graph.nodes.map((node) => (
            <Circle
              key={node.id}
              cx={node.x}
              cy={node.y}
              r={graphNodeRadius(node.degree)}
              fill={NOTE_KIND_COLORS[node.kind]}
              onPress={() => openNote(node.id)}
            />
          ))}
          {graph.nodes.map((node) =>
            labels || node.degree >= HUB_DEGREE ? (
              <SvgText
                key={node.id}
                x={node.x}
                y={node.y + graphNodeRadius(node.degree) + 10}
                fontSize={9}
                textAnchor="middle"
                fill={colors["--color-foreground-secondary"]}
              >
                {node.label}
              </SvgText>
            ) : null,
          )}
        </Svg>
      </ScrollView>
      <View className="flex-row flex-wrap gap-x-4 gap-y-1.5">
        {LEGEND.map((kind) => (
          <View key={kind} className="flex-row items-center gap-1.5">
            <View
              className="size-2.5 rounded-full"
              style={{ backgroundColor: NOTE_KIND_COLORS[kind] }}
            />
            <Text className="text-xs text-foreground-secondary">{m(NOTE_KIND_LABELS[kind])}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
