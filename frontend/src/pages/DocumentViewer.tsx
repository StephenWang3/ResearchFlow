import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Space, Tooltip, ColorPicker, Divider, Spin } from 'antd';
import {
  ArrowLeftOutlined,
  HighlightOutlined,
  BorderOutlined,
  EditOutlined,
  NodeIndexOutlined,
  SelectOutlined,
  UnorderedListOutlined,
  MessageOutlined,
} from '@ant-design/icons';
import { useDocumentStore } from '../stores/documentStore';
import { useAnnotationStore, useAnnotationToolStore, ANNOTATION_COLORS } from '../stores/annotationStore';
import { PDFRenderer } from '../features/documents/PDFRenderer';
import type { Annotation, AnnotationType, Document } from '../types';

export function DocumentViewer() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const documentId = parseInt(id || '0');

  // 使用本地状态
  const [currentDocument, setLocalCurrentDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);

  // 从 store 获取数据
  const documents = useDocumentStore((state) => state.documents);
  const annotations = useAnnotationStore((state) => state.annotations);
  const { activeTool, setActiveTool, activeColor, setActiveColor } = useAnnotationToolStore();

  // 从 store 获取操作函数
  const fetchDocuments = useDocumentStore.getState().fetchDocuments;
  const addAnnotation = useAnnotationStore.getState().addAnnotation;

  // 添加标注的回调
  const handleAddAnnotation = useCallback(async (annotationData: Omit<Annotation, 'id' | 'created_at' | 'updated_at'>) => {
    await addAnnotation(annotationData);
  }, [addAnnotation]);

  // 加载文档数据
  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      if (!id || documentId === 0) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        // 始终尝试获取最新文档列表（从数据库）
        await fetchDocuments();

        // 从 store 获取最新的文档
        const doc = useDocumentStore.getState().documents.find((d) => d.id === documentId);

        if (isMounted) {
          if (doc) {
            setLocalCurrentDocument(doc);
            await useAnnotationStore.getState().fetchAnnotations(documentId);
          } else {
            // 文档不存在
            setLocalCurrentDocument(null);
          }
        }
      } catch (error) {
        console.error('Failed to load document:', error);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [id, documentId, fetchDocuments]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <Spin size="large" tip="加载中..." />
      </div>
    );
  }

  if (!currentDocument || documentId === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 48 }}>
        <p>文档不存在</p>
        <Button onClick={() => navigate('/documents')}>返回文档列表</Button>
      </div>
    );
  }

  // 工具按钮配置
  const tools: { key: AnnotationType | 'select' | 'comment'; label: string; icon: React.ReactNode }[] = [
    { key: 'select', label: '选择', icon: <SelectOutlined /> },
    { key: 'highlight', label: '高亮', icon: <HighlightOutlined /> },
    { key: 'underline', label: '下划线', icon: <UnorderedListOutlined /> },
    { key: 'rectangle', label: '矩形框', icon: <BorderOutlined /> },
    { key: 'ink', label: '自由涂鸦', icon: <EditOutlined /> },
    { key: 'comment', label: '评论', icon: <MessageOutlined /> },
  ];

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
          background: '#fff',
        }}
      >
        <Tooltip title="返回">
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/documents')} />
        </Tooltip>

        <span style={{ fontWeight: 500, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {currentDocument.title}
        </span>

        <Divider type="vertical" />

        {/* 标注工具 */}
        <Space size={4}>
          {tools.map((tool) => (
            <Tooltip key={tool.key} title={tool.label}>
              <Button
                type={activeTool === tool.key ? 'primary' : 'text'}
                icon={tool.icon}
                onClick={() => setActiveTool(tool.key as AnnotationType | 'select' | 'comment')}
              />
            </Tooltip>
          ))}
        </Space>

        {/* 颜色选择器 */}
        {activeTool !== 'select' && activeTool !== 'comment' && (
          <>
            <Divider type="vertical" />
            <ColorPicker
              value={activeColor}
              onChange={(_, hex) => setActiveColor(hex)}
              presets={[
                {
                  label: '预设',
                  colors: ANNOTATION_COLORS,
                },
              ]}
              size="small"
            />
          </>
        )}

        <div style={{ flex: 1 }} />

        {/* 知识图谱按钮 */}
        <Button icon={<NodeIndexOutlined />} onClick={() => navigate(`/documents/${id}/graph`)}>
          知识图谱
        </Button>
      </div>

      {/* PDF 渲染区域 */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        <PDFRenderer
          documentId={documentId}
          activeTool={activeTool}
          activeColor={activeColor}
          annotations={annotations}
          onAddAnnotation={handleAddAnnotation}
        />
      </div>
    </div>
  );
}
