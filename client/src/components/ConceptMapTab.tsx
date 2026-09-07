import { useCallback } from "react";
import { ReactFlow, Background, Controls, MiniMap, useNodesState, useEdgesState, type Node, type Edge } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { SectionStatus } from "../api/client.js";

interface ConceptNode {
  id: string;
  label: string;
  description: string;
}

interface ConceptEdge {
  source: string;
  target: string;
  label: string;
}

interface Props {
  status: SectionStatus;
  content: { nodes: ConceptNode[]; edges: ConceptEdge[] } | null;
}

function buildFlowNodes(nodes: ConceptNode[]): Node[] {
  return nodes.map((n, i) => ({
    id: n.id,
    data: { label: <span title={n.description}>{n.label}</span> },
    position: {
      x: 150 + (i % 4) * 220,
      y: 100 + Math.floor(i / 4) * 160,
    },
  }));
}

function buildFlowEdges(edges: ConceptEdge[]): Edge[] {
  return edges.map((e, i) => ({
    id: `e-${i}`,
    source: e.source,
    target: e.target,
    label: e.label,
    type: "smoothstep",
  }));
}

export function ConceptMapTab({ status, content }: Props) {
  const initialNodes = content ? buildFlowNodes(content.nodes) : [];
  const initialEdges = content ? buildFlowEdges(content.edges) : [];

  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);

  const onInit = useCallback(() => {}, []);

  if (status === "pending") return <p aria-live="polite">Generating concept map…</p>;
  if (status === "error")   return <p role="alert">Concept map generation failed.</p>;
  if (!content)             return <p aria-live="polite">Generating concept map…</p>;

  return (
    <div style={{ height: 500, border: "1px solid #e0e0e0", borderRadius: 8, overflow: "hidden" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onInit={onInit}
        fitView
      >
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  );
}
