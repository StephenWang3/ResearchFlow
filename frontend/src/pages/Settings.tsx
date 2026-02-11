import { useEffect } from 'react';
import { Button, Card, Form, Input, Select, Space, Typography, message } from 'antd';
import { useUserStore } from '../stores/documentStore';

const { Title, Text } = Typography;

interface PreferenceValues {
  language: 'zh-CN' | 'en-US';
  defaultZoom: 'fit-width' | '100' | '125' | '150';
}

const PREFERENCE_KEY = 'researchflow.preferences';

export function Settings() {
  const user = useUserStore((state) => state.user);
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [preferenceForm] = Form.useForm<PreferenceValues>();

  useEffect(() => {
    profileForm.setFieldsValue({
      username: user?.username ?? '',
      email: user?.email ?? '',
    });

    const raw = localStorage.getItem(PREFERENCE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as PreferenceValues;
        preferenceForm.setFieldsValue(parsed);
      } catch (error) {
        console.error(error);
      }
    } else {
      preferenceForm.setFieldsValue({
        language: 'zh-CN',
        defaultZoom: 'fit-width',
      });
    }
  }, [profileForm, preferenceForm, user]);

  const handleProfileSave = () => {
    message.info('用户资料更新接口尚未接入，当前为占位表单。');
  };

  const handlePasswordSave = () => {
    message.info('修改密码接口尚未接入，当前为占位表单。');
    passwordForm.resetFields();
  };

  const handlePreferenceSave = (values: PreferenceValues) => {
    localStorage.setItem(PREFERENCE_KEY, JSON.stringify(values));
    message.success('阅读偏好已保存到本地');
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card>
        <Title level={4}>账号信息</Title>
        <Text type="secondary">用于展示和登录识别。</Text>
        <Form
          form={profileForm}
          layout="vertical"
          style={{ marginTop: 16, maxWidth: 520 }}
          onFinish={handleProfileSave}
        >
          <Form.Item label="用户名" name="username" rules={[{ required: true, message: '请输入用户名' }]}>
            <Input />
          </Form.Item>
          <Form.Item label="邮箱" name="email" rules={[{ required: true, message: '请输入邮箱' }]}>
            <Input />
          </Form.Item>
          <Button type="primary" htmlType="submit">
            保存
          </Button>
        </Form>
      </Card>

      <Card>
        <Title level={4}>账号安全</Title>
        <Text type="secondary">建议定期更新密码。</Text>
        <Form
          form={passwordForm}
          layout="vertical"
          style={{ marginTop: 16, maxWidth: 520 }}
          onFinish={handlePasswordSave}
        >
          <Form.Item
            label="当前密码"
            name="currentPassword"
            rules={[{ required: true, message: '请输入当前密码' }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            label="新密码"
            name="newPassword"
            rules={[{ required: true, message: '请输入新密码' }]}
          >
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit">
            修改密码
          </Button>
        </Form>
      </Card>

      <Card>
        <Title level={4}>阅读偏好</Title>
        <Text type="secondary">只影响本设备上的阅读体验。</Text>
        <Form
          form={preferenceForm}
          layout="vertical"
          style={{ marginTop: 16, maxWidth: 520 }}
          onFinish={handlePreferenceSave}
        >
          <Form.Item label="界面语言" name="language" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'zh-CN', label: '中文' },
                { value: 'en-US', label: 'English' },
              ]}
            />
          </Form.Item>
          <Form.Item label="默认缩放" name="defaultZoom" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'fit-width', label: '适应宽度' },
                { value: '100', label: '100%' },
                { value: '125', label: '125%' },
                { value: '150', label: '150%' },
              ]}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit">
            保存偏好
          </Button>
        </Form>
      </Card>
    </Space>
  );
}
