import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Space, Tooltip, ColorPicker, Divider, Spin, Select } from 'antd';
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
import { useAnnotationStore, useAnnotationToolStore, ANNOTATION_COLORS } from '../stores/annotationStore';
import { PDFRenderer } from '../features/documents/PDFRenderer';
import type { Annotation, AnnotationType, Document, GroupMember } from '../types';
import { documentService } from '../services/documentService';
import { groupService } from '../services/groupService';
import { useUserStore } from '../stores/documentStore';

export function DocumentViewer() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const documentId = parseInt(id || '0');
  const groupId = Number(searchParams.get('group_id') || 0) || undefined;

  // 使用本地状态
  const [currentDocument, setLocalCurrentDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState(true);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const currentUser = useUserStore((state) => state.user);

  // 从 store 获取数据
  const authorFilter = useAnnotationStore((state) => state.authorFilter);
  const annotations = useAnnotationStore((state) =>
    state.getFilteredAnnotations(currentUser?.id)
  );
  const { activeTool, setActiveTool, activeColor, setActiveColor } = useAnnotationToolStore();

  // 从 store 获取操作函数
  const addAnnotation = useAnnotationStore.getState().addAnnotation;

  // 添加标注的回调
  const handleAddAnnotation = useCallback(async (annotationData: Omit<Annotation, 'id' | 'created_at' | 'updated_at'>) => {
    await addAnnotation(annotationData);
  }, [addAnnotation]);

  const handleAuthorFilterChange = useCallback((value: 'all' | 'me' | number) => {
    useAnnotationStore.getState().setAuthorFilter(value);
  }, []);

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
        const doc = await documentService.getDocument(documentId, groupId);
        const groupDetail = groupId ? await groupService.getGroupDetail(groupId) : null;

        if (isMounted) {
          if (doc) {
            setLocalCurrentDocument(doc);
            setGroupMembers(groupDetail?.members || []);
            useAnnotationStore.getState().setCurrentGroupId(groupId || null);
            useAnnotationStore.getState().setAuthorFilter('all');
            await useAnnotationStore.getState().fetchAnnotations(documentId, groupId);
          } else {
            // 文档不存在
            setLocalCurrentDocument(null);
            setGroupMembers([]);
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
  }, [id, documentId, groupId]);

  useEffect(() => {
    if (!groupId) {
      useAnnotationStore.getState().setAuthorFilter('all');
      setGroupMembers([]);
    }
  }, [groupId]);

  const authorOptions = useMemo(() => {
    const options: Array<{ label: string; value: 'all' | 'me' | number }> = [
      { label: '全部成员', value: 'all' },
      { label: '仅我', value: 'me' },
    ];
    groupMembers.forEach((member) => {
      options.push({
        label: member.username,
        value: member.user_id,
      });
    });
    return options;
  }, [groupMembers]);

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

        {groupId && (
          <>
            <Select
              value={authorFilter}
              onChange={handleAuthorFilterChange}
              options={authorOptions}
              style={{ width: 180 }}
              placeholder="筛选标注成员"
            />
            <Divider type="vertical" />
          </>
        )}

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
          groupId={groupId}
        />
      </div>
    </div>
  );
}
