import { FormField } from './FormField';

/** Thông tin tùy chọn dùng chung cho hồ sơ khách hàng và biểu mẫu đặt tour. */
export function PassengerIdentityFields({ passenger, onChange, namePrefix }) {
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const input = field => ({
    name: `${namePrefix}-${field}`,
    value: passenger[field] ?? '',
    onChange: event => onChange(field, event.target.value)
  });

  return <>
    <FormField label="Ngày sinh (tùy chọn)" type="date" max={today} {...input('date_of_birth')} />
    <FormField label="Giới tính (tùy chọn)" as="select" {...input('gender')}>
      <option value="">Chưa cung cấp</option>
      <option value="male">Nam</option>
      <option value="female">Nữ</option>
      <option value="other">Khác</option>
    </FormField>
    <FormField label="Loại giấy tờ (tùy chọn)" as="select" {...input('document_type')}>
      <option value="">Chưa cung cấp</option>
      <option value="id_card">CCCD/CMND</option>
      <option value="passport">Hộ chiếu</option>
    </FormField>
    <FormField label="Số giấy tờ (tùy chọn)" {...input('document_number')} maxLength={100} autoComplete="off" />
  </>;
}
