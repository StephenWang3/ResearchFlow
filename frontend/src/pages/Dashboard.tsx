import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, message, Card, Empty, Progress, Tabs, Select, Space, Button, Modal, Form, Checkbox } from 'antd';
import { InboxOutlined, FilePdfOutlined } from '@ant-design/icons';
import type { UploadProps } from 'antd';
import { useDocumentStore } from '../stores/documentStore';
import { groupService } from '../services/groupService';
import { Group } from '../types';
import { useUserStore } from '../stores/documentStore';

const { Dragger } = Upload;

export function Dashboard() {
  const navigate = useNavigate();
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [groups, setGroups] = useState<Group[]>([]);
  const [defaultGroupId, setDefaultGroupId] = useState<number | null>(null);
  const [tabKey, setTabKey] = useState<'personal' | 'group'>('personal');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareDocId, setShareDocId] = useState<number | null>(null);
  const [shareForm] = Form.useForm<{ groupId: number; copyAnnotations: boolean }>();
  const user = useUserStore((state) => state.user);

  const personalDocuments = useDocumentStore((state) => state.personalDocuments);
  const groupDocuments = useDocumentStore((state) => state.groupDocuments);
  const activeGroupId = useDocumentStore((state) => state.activeGroupId);
  const uploadProgress = useDocumentStore((state) => state.uploadProgress);
  const isLoading = useDocumentStore((state) => state.isLoading);

  const fetchDocuments = useDocumentStore.getState().fetchDocuments;
  const fetchGroupDocuments = useDocumentStore.getState().fetchGroupDocuments;
  const setActiveGroupId = useDocumentStore.getState().setActiveGroupId;
  const uploadDocument = useDocumentStore.getState().uploadDocument;
  const shareDocumentToGroup = useDocumentStore.getState().shareDocumentToGroup;
  const syncAnnotationsToGroup = useDocumentStore.getState().syncAnnotationsToGroup;
  const unshareDocumentFromGroup = useDocumentStore.getState().unshareDocumentFromGroup;

  const getDefaultGroupStorageKey = () => {
    if (user?.id) {
      return `researchflow_default_group_${user.id}`;
    }
    return 'researchflow_default_group_guest';
  };

  const loadDefaultGroupId = () => {
    const raw = localStorage.getItem(getDefaultGroupStorageKey());
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  };

  const saveDefaultGroupId = (groupId: number) => {
    localStorage.setItem(getDefaultGroupStorageKey(), String(groupId));
    setDefaultGroupId(groupId);
  };

  useEffect(() => {
    const loadDocuments = async () => {
      try {
        const [_, userGroups] = await Promise.all([
          fetchDocuments(),
          groupService.getMyGroups(),
        ]);
        setGroups(userGroups);
        const storedDefaultGroupId = loadDefaultGroupId();
        let nextGroupId: number | null = null;

        if (
          storedDefaultGroupId &&
          userGroups.some((group) => group.id === storedDefaultGroupId)
        ) {
          nextGroupId = storedDefaultGroupId;
          setDefaultGroupId(storedDefaultGroupId);
        } else if (userGroups.length > 0) {
          nextGroupId = userGroups[0].id;
          if (storedDefaultGroupId) {
            localStorage.removeItem(getDefaultGroupStorageKey());
          }
          setDefaultGroupId(null);
        }

        if (nextGroupId) {
          setActiveGroupId(nextGroupId);
        } else {
          setActiveGroupId(null);
          setDefaultGroupId(null);
        }
      } catch (error) {
        console.error('Failed to load documents:', error);
      } finally {
        setIsInitialLoading(false);
      }
    };
    loadDocuments();
  }, [fetchDocuments, setActiveGroupId, user?.id]);

  useEffect(() => {
    if (activeGroupId) {
      fetchGroupDocuments(activeGroupId);
    }
  }, [activeGroupId, fetchGroupDocuments]);

  const handleChange: UploadProps['onChange'] = async ({ file }) => {
    if (file.status === 'uploading') {
      try {
        message.loading({ content: '上传中...', key: 'upload' });

        await uploadDocument(file.originFileObj as File, (progress) => {
          message.loading({ content: `上传中: ${progress}%`, key: 'upload' });
        });

        message.success({ content: '上传成功', key: 'upload' });
        await fetchDocuments();
      } catch (error) {
        console.error('Upload error:', error);
        message.error({ content: '上传失败', key: 'upload' });
      }
    }
  };

  const openPersonalDocument = (documentId: number) => {
    navigate(`/documents/${documentId}`);
  };

  const openGroupDocument = (documentId: number) => {
    if (!activeGroupId) return;
    navigate(`/documents/${documentId}?group_id=${activeGroupId}`);
  };

  const openShareModal = (docId: number) => {
    setShareDocId(docId);
    shareForm.setFieldsValue({
      groupId: activeGroupId || groups[0]?.id,
      copyAnnotations: false,
    });
    setShareModalOpen(true);
  };

  const handleShare = async (values: { groupId: number; copyAnnotations: boolean }) => {
    if (!shareDocId) return;
    try {
      const result = await shareDocumentToGroup(shareDocId, values.groupId, values.copyAnnotations);
      if (result.alreadyShared) {
        message.info('文档已在该小组共享，可使用“同步新增标注”更新');
      } else if (values.copyAnnotations) {
        message.success(`已分享至小组，并复制 ${result.copied} 条标注（跳过 ${result.skipped} 条）`);
      } else {
        message.success('已分享至小组');
      }
      setShareModalOpen(false);
      setShareDocId(null);
    } catch (error) {
      console.error(error);
      message.error('分享失败（需文档上传者且具备小组管理权限）');
    }
  };

  const handleSyncAnnotations = async (docId: number) => {
    if (!activeGroupId) return;
    try {
      const result = await syncAnnotationsToGroup(docId, activeGroupId);
      if (result.copied === 0) {
        message.info('没有新增标注可同步');
      } else {
        message.success(`已同步 ${result.copied} 条新增标注（跳过 ${result.skipped} 条）`);
      }
    } catch (error) {
      console.error(error);
      message.error('同步新增标注失败');
    }
  };

  const handleUnshare = async (docId: number) => {
    if (!activeGroupId) return;
    try {
      await unshareDocumentFromGroup(docId, activeGroupId);
      message.success('已取消分享');
    } catch (error) {
      console.error(error);
      message.error('取消分享失败（需小组管理权限）');
    }
  };

  const showLoading = isInitialLoading || isLoading;
  const sharedDocIdSet = new Set(groupDocuments.map((doc) => doc.id));

  const handleSetDefaultGroup = () => {
    if (!activeGroupId) {
      message.warning('请先选择一个小组');
      return;
    }
    saveDefaultGroupId(activeGroupId);
    message.success('已设置为默认小组');
  };

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <span>当前小组：</span>
        <Select
          style={{ width: 260 }}
          placeholder="请选择小组"
          value={activeGroupId || undefined}
          onChange={(value) => setActiveGroupId(value)}
          options={groups.map((group) => ({
            label: defaultGroupId === group.id ? `${group.name}（默认）` : group.name,
            value: group.id,
          }))}
        />
        <Button onClick={handleSetDefaultGroup} disabled={!activeGroupId}>
          设为默认
        </Button>
      </Space>

      <Tabs
        activeKey={tabKey}
        onChange={(key) => setTabKey(key as 'personal' | 'group')}
        items={[
          {
            key: 'personal',
            label: '我的文档',
            children: (
              <>
                <div style={{ marginBottom: 24 }}>
                  <Dragger
                    accept=".pdf"
                    showUploadList={false}
                    onChange={handleChange}
                    multiple
                    disabled={showLoading}
                    style={{ padding: 24 }}
                  >
                    <p className="ant-upload-drag-icon">
                      <InboxOutlined />
                    </p>
                    <p className="ant-upload-text">点击或拖拽 PDF 文件到此区域上传</p>
                    <p className="ant-upload-hint">上传后可将文档分享至小组协作</p>
                  </Dragger>
                  {uploadProgress > 0 && uploadProgress < 100 && (
                    <Progress percent={uploadProgress} status="active" />
                  )}
                </div>

                {showLoading ? (
                  <div style={{ textAlign: 'center', padding: 48 }}>加载中...</div>
                ) : personalDocuments.length === 0 ? (
                  <Empty description="暂无个人文档，上传一个 PDF 开始吧" />
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                      gap: 16,
                    }}
                  >
                    {personalDocuments.map((doc) => (
                      <Card
                        key={doc.id}
                        hoverable
                        style={{ cursor: 'pointer' }}
                        onClick={() => openPersonalDocument(doc.id)}
                        cover={
                          <div
                            style={{
                              height: 120,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: '#f5f5f5',
                            }}
                          >
                            <FilePdfOutlined style={{ fontSize: 48, color: '#f5222d' }} />
                          </div>
                        }
                      >
                        <Card.Meta
                          title={doc.title.length > 20 ? doc.title.slice(0, 20) + '...' : doc.title}
                          description={`${doc.page_count} 页`}
                        />
                        <div style={{ marginTop: 12 }}>
                          {activeGroupId && sharedDocIdSet.has(doc.id) ? (
                            <Button
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSyncAnnotations(doc.id);
                              }}
                            >
                              同步新增标注
                            </Button>
                          ) : (
                            <Button
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                openShareModal(doc.id);
                              }}
                            >
                              分享到小组
                            </Button>
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </>
            ),
          },
          {
            key: 'group',
            label: '小组文档',
            children: (
              <>
                {!activeGroupId ? (
                  <Empty description="你还没有可查看的小组" />
                ) : showLoading ? (
                  <div style={{ textAlign: 'center', padding: 48 }}>加载中...</div>
                ) : groupDocuments.length === 0 ? (
                  <Empty description="该小组暂无共享文档" />
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                      gap: 16,
                    }}
                  >
                    {groupDocuments.map((doc) => (
                      <Card
                        key={doc.id}
                        hoverable
                        style={{ cursor: 'pointer' }}
                        onClick={() => openGroupDocument(doc.id)}
                        cover={
                          <div
                            style={{
                              height: 120,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: '#f5f5f5',
                            }}
                          >
                            <FilePdfOutlined style={{ fontSize: 48, color: '#f5222d' }} />
                          </div>
                        }
                      >
                        <Card.Meta
                          title={doc.title.length > 20 ? doc.title.slice(0, 20) + '...' : doc.title}
                          description={`${doc.page_count} 页`}
                        />
                        <div style={{ marginTop: 12 }}>
                          <Button
                            size="small"
                            danger
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUnshare(doc.id);
                            }}
                          >
                            取消分享
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </>
            ),
          },
        ]}
      />

      <Modal
        title="分享到小组"
        open={shareModalOpen}
        onCancel={() => setShareModalOpen(false)}
        onOk={() => shareForm.submit()}
        okText="分享"
        cancelText="取消"
      >
        <Form form={shareForm} layout="vertical" onFinish={handleShare}>
          <Form.Item
            label="目标小组"
            name="groupId"
            rules={[{ required: true, message: '请选择小组' }]}
          >
            <Select options={groups.map((group) => ({ label: group.name, value: group.id }))} />
          </Form.Item>
          <Form.Item name="copyAnnotations" valuePropName="checked">
            <Checkbox>同时复制我的标注到小组</Checkbox>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
