import { useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Tooltip, Space } from 'antd';
import { ArrowLeftOutlined, NodeIndexOutlined, DownloadOutlined } from '@ant-design/icons';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  NodeChange,
  EdgeChange,
  OnNodesChange,
  OnEdgesChange,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { useKnowledgeGraphStore } from '../stores/knowledgeGraphStore';
import { useAnnotationStore } from '../stores/annotationStore';
import { useDocumentStore } from '../stores/documentStore';

// 自定义节点
function AnnotationNode({ data }: { data: { label: string; color?: string; page_number?: number } }) {
  return (
    <div
      style={{
        padding: '8px 16px',
        borderRadius: 8,
        background: data.color || '#fff',
        border: '2px solid #333',
        minWidth: 100,
        textAlign: 'center',
        fontSize: 12,
      }}
    >
      <div>{data.label}</div>
      {data.page_number && <div style={{ fontSize: 10, color: '#666' }}>页码: {data.page_number}</div>}
    </div>
  );
}

const nodeTypes = {
  annotation: AnnotationNode,
};

export function KnowledgeGraph() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // 使用 React Flow 的本地状态
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const { selectNode } = useKnowledgeGraphStore();
  const { selectAnnotation, annotations } = useAnnotationStore();
  const { currentDocument, fetchDocuments } = useDocumentStore();

  // 从标注生成图谱
  const generateFromAnnotations = useCallback(() => {
    if (annotations.length === 0) return;

    const newNodes: Node[] = annotations.map((ann) => ({
      id: `ann_${ann.id}`,
      type: 'annotation',
      position: {
        x: Math.random() * 400,
        y: Math.random() * 400,
      },
      data: {
        label: ann.content?.slice(0, 30) || ann.type,
        color: ann.color,
        page_number: ann.page_number,
        annotation_data: ann,
      },
    }));

    setNodes(newNodes);
    setEdges([]);
  }, [annotations, setNodes, setEdges]);

  // 节点点击 - 联动 PDF
  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      selectNode(node.id);
      if (node.id.startsWith('ann_')) {
        const annotationId = parseInt(node.id.replace('ann_', ''));
        selectAnnotation(annotationId);
      }
    },
    [selectNode, selectAnnotation]
  );

  // 处理连线
  const handleConnect = useCallback(
    (params: Connection) => {
      setEdges(
        addEdge(
          {
            id: `edge_${Date.now()}`,
            source: params.source!,
            target: params.target!,
            type: 'smoothstep',
          },
          edges
        )
      );
    },
    [edges, setEdges]
  );

  useEffect(() => {
    if (id) {
      fetchDocuments();
    }
  }, [id, fetchDocuments]);

  return (
    <div style={{ height: 'calc(100vh - 100px)', display: 'flex', flexDirection: 'column' }}>
      {/* 顶部工具栏 */}
      <div
        style={{
          padding: '8px 16px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <Tooltip title="返回">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/documents/${id}`)} />
        </Tooltip>

        <span style={{ fontWeight: 500 }}>
          {currentDocument?.title || '知识图谱'}
        </span>

        <Space>
          <Button onClick={generateFromAnnotations} icon={<NodeIndexOutlined />}>
            从标注生成
          </Button>
          <Button icon={<DownloadOutlined />}>导出</Button>
        </Space>
      </div>

      {/* 图谱画布 */}
      <div style={{ flex: 1 }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={handleConnect}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          fitView
          attributionPosition="bottom-left"
        >
          <Background />
          <Controls />
          <MiniMap />
        </ReactFlow>
      </div>
    </div>
  );
}
