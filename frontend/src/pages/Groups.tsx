import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Empty,
  Form,
  Input,
  List,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
  message,
  Dropdown,
} from 'antd';
import { EditOutlined, MoreOutlined, PlusOutlined, SwapOutlined, TeamOutlined } from '@ant-design/icons';
import axios from 'axios';
import { Group, GroupDetail } from '../types';
import { groupService } from '../services/groupService';
import { useUserStore } from '../stores/documentStore';

const { Title, Text } = Typography;
const ROLE_LABEL_MAP: Record<string, string> = {
  owner: '创建者',
  admin: '管理员',
  member: '成员',
};

export function Groups() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [selectedGroupDetail, setSelectedGroupDetail] = useState<GroupDetail | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isSubmittingTransfer, setIsSubmittingTransfer] = useState(false);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);
  const [isSubmittingLeave, setIsSubmittingLeave] = useState(false);
  const [operatingMemberId, setOperatingMemberId] = useState<number | null>(null);
  const [createForm] = Form.useForm();
  const [joinForm] = Form.useForm();
  const [editForm] = Form.useForm();
  const [transferForm] = Form.useForm<{ newOwnerId: number }>();
  const user = useUserStore((state) => state.user);

  const selectedGroup = useMemo(() => groups.find((group) => group.id === selectedGroupId) || null, [groups, selectedGroupId]);
  const currentMember = useMemo(
    () => selectedGroupDetail?.members.find((member) => member.user_id === user?.id) || null,
    [selectedGroupDetail, user]
  );
  const isManager = !!currentMember && (currentMember.role === 'owner' || currentMember.role === 'admin');
  const isOwner = currentMember?.role === 'owner';
  const isSoloGroup = selectedGroupDetail?.member_count === 1;

  const loadGroups = async () => {
    setIsLoadingList(true);
    try {
      const data = await groupService.getMyGroups();
      setGroups(data);
      if (data.length === 0) {
        setSelectedGroupId(null);
        return;
      }

      const hasSelected = selectedGroupId !== null && data.some((group) => group.id === selectedGroupId);
      if (!hasSelected) {
        setSelectedGroupId(data[0].id);
      }
    } catch (error) {
      console.error(error);
      message.error('加载小组失败');
    } finally {
      setIsLoadingList(false);
    }
  };

  const loadGroupDetail = async (groupId: number) => {
    setIsLoadingDetail(true);
    try {
      const detail = await groupService.getGroupDetail(groupId);
      setSelectedGroupDetail(detail);
    } catch (error) {
      console.error(error);
      message.error('加载小组详情失败');
      setSelectedGroupDetail(null);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  useEffect(() => {
    if (selectedGroupId) {
      loadGroupDetail(selectedGroupId);
    } else {
      setSelectedGroupDetail(null);
    }
  }, [selectedGroupId]);

  const handleCreate = async (values: { name: string; description?: string }) => {
    try {
      const created = await groupService.createGroup(values);
      message.success('小组创建成功');
      setIsCreateOpen(false);
      createForm.resetFields();
      await loadGroups();
      setSelectedGroupId(created.id);
    } catch (error) {
      console.error(error);
      message.error('创建小组失败');
    }
  };

  const handleJoin = async (values: { groupId: string }) => {
    const groupId = Number(values.groupId);
    if (!Number.isInteger(groupId) || groupId <= 0) {
      message.error('请输入正确的小组 ID');
      return;
    }
    try {
      const joined = await groupService.joinGroup(groupId);
      message.success(`已加入小组：${joined.name}`);
      setIsJoinOpen(false);
      joinForm.resetFields();
      await loadGroups();
      setSelectedGroupId(joined.id);
    } catch (error) {
      console.error(error);
      message.error('加入小组失败，请确认小组 ID 是否存在');
    }
  };

  const getErrorMessage = (error: unknown, fallback: string) => {
    if (axios.isAxiosError(error)) {
      const detail = error.response?.data?.detail;
      if (typeof detail === 'string' && detail.length > 0) {
        return detail;
      }
    }
    return fallback;
  };

  const openEditModal = () => {
    if (!selectedGroupDetail) return;
    editForm.setFieldsValue({
      name: selectedGroupDetail.name,
      description: selectedGroupDetail.description || '',
    });
    setIsEditOpen(true);
  };

  const handleEdit = async (values: { name: string; description?: string }) => {
    if (!selectedGroupId) return;
    try {
      await groupService.updateGroup(selectedGroupId, values);
      message.success('小组信息已更新');
      setIsEditOpen(false);
      await loadGroups();
      await loadGroupDetail(selectedGroupId);
    } catch (error) {
      console.error(error);
      message.error(getErrorMessage(error, '更新失败，仅创建者或管理员可编辑'));
    }
  };

  const handleLeave = async () => {
    if (!selectedGroupId) return;
    try {
      setIsSubmittingLeave(true);
      await groupService.leaveGroup(selectedGroupId);
      message.success('已退出小组');
      setSelectedGroupDetail(null);
      setSelectedGroupId(null);
      await loadGroups();
    } catch (error) {
      console.error(error);
      message.error(getErrorMessage(error, '退出失败'));
    } finally {
      setIsSubmittingLeave(false);
    }
  };

  const openTransferModal = () => {
    transferForm.resetFields();
    setIsTransferOpen(true);
  };

  const handleTransfer = async (values: { newOwnerId: number }) => {
    if (!selectedGroupId) return;
    try {
      setIsSubmittingTransfer(true);
      await groupService.transferOwnership(selectedGroupId, values.newOwnerId);
      message.success('组长权限转让成功');
      setIsTransferOpen(false);
      transferForm.resetFields();
      await loadGroups();
      await loadGroupDetail(selectedGroupId);
    } catch (error) {
      console.error(error);
      message.error(getErrorMessage(error, '转让失败'));
    } finally {
      setIsSubmittingTransfer(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!selectedGroupId) return;
    try {
      setIsSubmittingDelete(true);
      await groupService.deleteGroup(selectedGroupId);
      message.success('小组已解散');
      setSelectedGroupDetail(null);
      setSelectedGroupId(null);
      await loadGroups();
    } catch (error) {
      console.error(error);
      message.error(getErrorMessage(error, '解散小组失败'));
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  const handleSetMemberRole = async (memberUserId: number, role: 'admin' | 'member') => {
    if (!selectedGroupId) return;
    try {
      setOperatingMemberId(memberUserId);
      const updated = await groupService.updateMemberRole(selectedGroupId, memberUserId, role);
      setSelectedGroupDetail(updated);
      await loadGroups();
      message.success(role === 'admin' ? '已设为管理员' : '已取消管理员');
    } catch (error) {
      console.error(error);
      message.error(getErrorMessage(error, '更新成员角色失败'));
    } finally {
      setOperatingMemberId(null);
    }
  };

  const handleRemoveMember = async (memberUserId: number) => {
    if (!selectedGroupId) return;
    try {
      setOperatingMemberId(memberUserId);
      await groupService.removeMember(selectedGroupId, memberUserId);
      await loadGroups();
      await loadGroupDetail(selectedGroupId);
      message.success('成员已移除');
    } catch (error) {
      console.error(error);
      message.error(getErrorMessage(error, '移除成员失败'));
    } finally {
      setOperatingMemberId(null);
    }
  };

  const transferCandidates = (selectedGroupDetail?.members || []).filter(
    (member) => !user || member.user_id !== user.id
  );

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 16 }}>
      <Card
        title={
          <Space>
            <TeamOutlined />
            我的小组
          </Space>
        }
        extra={
          <Space>
            <Button size="small" onClick={() => setIsJoinOpen(true)}>
              加入
            </Button>
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => setIsCreateOpen(true)}>
              创建
            </Button>
          </Space>
        }
      >
        {isLoadingList ? (
          <div style={{ padding: '24px 0', textAlign: 'center' }}>
            <Spin />
          </div>
        ) : groups.length === 0 ? (
          <Empty description="你还没有加入任何小组" />
        ) : (
          <List
            itemLayout="vertical"
            dataSource={groups}
            renderItem={(group) => (
              <List.Item
                onClick={() => setSelectedGroupId(group.id)}
                style={{
                  cursor: 'pointer',
                  borderRadius: 8,
                  padding: 12,
                  background: selectedGroupId === group.id ? '#e6f4ff' : 'transparent',
                }}
              >
                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                  <Space>
                    <Text strong>{group.name}</Text>
                    <Tag color="blue">{group.member_count} 人</Tag>
                  </Space>
                  <Text type="secondary">{group.description || '暂无描述'}</Text>
                  <Text type="secondary">ID: {group.id}</Text>
                </Space>
              </List.Item>
            )}
          />
        )}
      </Card>

      <Card>
        {!selectedGroup ? (
          <Empty description="请选择一个小组查看详情" />
        ) : isLoadingDetail ? (
          <div style={{ padding: '48px 0', textAlign: 'center' }}>
            <Spin />
          </div>
        ) : selectedGroupDetail ? (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <div>
              <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                <Title level={4} style={{ marginBottom: 8 }}>
                  {selectedGroupDetail.name}
                </Title>
                <Space>
                  {isManager ? (
                    <Button icon={<EditOutlined />} onClick={openEditModal}>
                      编辑小组
                    </Button>
                  ) : null}
                  {isManager && !isSoloGroup ? (
                    <Button icon={<SwapOutlined />} onClick={openTransferModal}>
                      转让组长
                    </Button>
                  ) : null}
                  {isManager && isSoloGroup ? (
                    <Popconfirm
                      title="确认解散小组？"
                      description="解散后小组和成员关系将被删除。"
                      onConfirm={handleDeleteGroup}
                      okText="解散"
                      cancelText="取消"
                    >
                      <Button danger loading={isSubmittingDelete}>
                        解散小组
                      </Button>
                    </Popconfirm>
                  ) : (
                    <Popconfirm
                      title="确认退出该小组？"
                      description="退出后将无法访问该组共享内容。"
                      onConfirm={handleLeave}
                      okText="退出"
                      cancelText="取消"
                    >
                      <Button danger loading={isSubmittingLeave}>
                        退出小组
                      </Button>
                    </Popconfirm>
                  )}
                </Space>
              </Space>
              <Text type="secondary">{selectedGroupDetail.description || '暂无描述'}</Text>
            </div>

            <div>
              <Title level={5}>成员</Title>
              <List
                dataSource={selectedGroupDetail.members}
                renderItem={(member) => (
                  <List.Item>
                    <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                      <Space>
                        <Text strong>{member.username}</Text>
                        <Text type="secondary">{member.email}</Text>
                      </Space>
                      <Space>
                        <Tag color={member.role === 'owner' ? 'gold' : member.role === 'admin' ? 'blue' : 'default'}>
                          {ROLE_LABEL_MAP[member.role] || member.role}
                        </Tag>
                        {isManager && member.user_id !== user?.id && member.role !== 'owner' ? (
                          <Dropdown
                            menu={{
                              items: [
                                member.role !== 'admin'
                                  ? {
                                      key: 'set-admin',
                                      label: '设为管理员',
                                      onClick: () => handleSetMemberRole(member.user_id, 'admin'),
                                    }
                                  : {
                                      key: 'set-member',
                                      label: '取消管理员',
                                      onClick: () => handleSetMemberRole(member.user_id, 'member'),
                                    },
                                {
                                  key: 'remove',
                                  label: '移除成员',
                                  danger: true,
                                  onClick: () => handleRemoveMember(member.user_id),
                                },
                              ],
                            }}
                            trigger={['click']}
                          >
                            <Button
                              size="small"
                              icon={<MoreOutlined />}
                              loading={operatingMemberId === member.user_id}
                            />
                          </Dropdown>
                        ) : null}
                      </Space>
                    </Space>
                  </List.Item>
                )}
              />
            </div>

            <div>
              <Title level={5}>协作说明</Title>
              <Text type="secondary">
                下一步会把文档和标注绑定到小组，实现组内共享阅读与批注协作。
              </Text>
            </div>
          </Space>
        ) : (
          <Empty description="未加载到小组详情" />
        )}
      </Card>

      <Modal
        title="创建小组"
        open={isCreateOpen}
        onCancel={() => setIsCreateOpen(false)}
        onOk={() => createForm.submit()}
        okText="创建"
        cancelText="取消"
      >
        <Form form={createForm} layout="vertical" onFinish={handleCreate}>
          <Form.Item label="小组名称" name="name" rules={[{ required: true, message: '请输入小组名称' }]}>
            <Input placeholder="例如：NLP 论文阅读组" />
          </Form.Item>
          <Form.Item label="小组描述" name="description">
            <Input.TextArea rows={3} placeholder="可选：简要介绍小组研究方向" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="加入小组"
        open={isJoinOpen}
        onCancel={() => setIsJoinOpen(false)}
        onOk={() => joinForm.submit()}
        okText="加入"
        cancelText="取消"
      >
        <Form form={joinForm} layout="vertical" onFinish={handleJoin}>
          <Form.Item label="小组 ID" name="groupId" rules={[{ required: true, message: '请输入小组 ID' }]}>
            <Input placeholder="请输入数字 ID" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="编辑小组"
        open={isEditOpen}
        onCancel={() => setIsEditOpen(false)}
        onOk={() => editForm.submit()}
        okText="保存"
        cancelText="取消"
      >
        <Form form={editForm} layout="vertical" onFinish={handleEdit}>
          <Form.Item label="小组名称" name="name" rules={[{ required: true, message: '请输入小组名称' }]}>
            <Input placeholder="例如：NLP 论文阅读组" />
          </Form.Item>
          <Form.Item label="小组描述" name="description">
            <Input.TextArea rows={3} placeholder="可选：简要介绍小组研究方向" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="转让组长"
        open={isTransferOpen}
        onCancel={() => setIsTransferOpen(false)}
        onOk={() => transferForm.submit()}
        okText="确认转让"
        cancelText="取消"
        okButtonProps={{ loading: isSubmittingTransfer }}
      >
        <Form form={transferForm} layout="vertical" onFinish={handleTransfer}>
          <Form.Item
            label="新组长"
            name="newOwnerId"
            rules={[{ required: true, message: '请选择新组长' }]}
          >
            <Select
              placeholder="请选择成员"
              options={transferCandidates.map((member) => ({
                value: member.user_id,
                label: `${member.username} (${member.email})`,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
