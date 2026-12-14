import { useState } from 'react';
import { EmptyState, Feedback, Pagination, RequestState } from '../../components/Feedback';
import { FormField } from '../../components/FormField';
import { useAuth } from '../../hooks/useAuth';
import { useResource } from '../../hooks/useResource';
import { api } from '../../services/api';
import { dateTime, money } from '../../services/format';

const datetimeInput = value => value?.replace(' ', 'T').slice(0, 19) || '';

/** Quản lý mã, thời hạn và hạn mức. Chỉ tắt mã để giữ lịch sử của các đơn đã đặt. */
export function PromotionsPage() {
  const { can } = useAuth();
  const [filters, setFilters] = useState({ page: 1, limit: 20, q: '', status: '' });
  const resource = useResource('/manage/promotions?' + new URLSearchParams(filters));
  const [editing, setEditing] = useState(null);
  const [state, setState] = useState({});
  const canWrite = can('promotions.write');

  function filter(event) {
    event.preventDefault();
    setFilters({ ...filters, ...Object.fromEntries(new FormData(event.currentTarget)), page: 1 });
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    for (const field of ['max_discount_amount', 'max_usage']) body[field] = body[field].trim() || null;
    if (body.max_discount_amount) body.max_discount_amount = body.max_discount_amount.replace(',', '.');
    if (editing) delete body.code;
    setState({ saving: true });
    try {
      if (editing) await api.patch('/manage/promotions/' + editing.id, body);
      else await api.post('/manage/promotions', body);
      setEditing(null);
      form.reset();
      setState({ success: 'Đã lưu mã giảm giá.' });
      resource.reload();
    } catch (error) {
      setState({ error: error.message || 'Không thể lưu mã giảm giá.' });
    }
  }

  return <>
    <h1>Khuyến mãi</h1>
    <Feedback {...state} />
    <div className="management-split">
      <section className="panel">
        <h2>Mã giảm giá</h2>
        <form className="form-grid" onSubmit={filter}>
          <FormField label="Tìm mã" name="q" maxLength={50} />
          <FormField label="Trạng thái" name="status" as="select">
            <option value="">Tất cả</option>
            <option value="active">Đang bật</option>
            <option value="inactive">Đã tắt</option>
          </FormField>
          <div><button className="button secondary">Lọc</button></div>
        </form>
        <RequestState resource={resource}>
          {resource.data?.length ? <div className="item-list">{resource.data.map(promotion =>
            <article key={promotion.id}>
              <div>
                <strong>{promotion.code} · Giảm {promotion.discount_percent}%</strong>
                <small>{promotion.status === 'active' ? 'Đang bật' : 'Đã tắt'} · {promotion.used_count}{promotion.max_usage != null ? '/' + promotion.max_usage : ''} lượt đã dùng hoặc đang giữ</small>
                {promotion.max_discount_amount != null && <small>Giảm tối đa {money(promotion.max_discount_amount)}</small>}
                <small>{dateTime(promotion.valid_from, true)} đến {dateTime(promotion.valid_until, true)}</small>
              </div>
              {canWrite && <button type="button" className="button small secondary" onClick={() => { setEditing(promotion); setState({}); }} disabled={state.saving}>Chỉnh sửa</button>}
            </article>
          )}</div> : <EmptyState title="Không có mã phù hợp">Đổi bộ lọc hoặc tạo mã giảm giá.</EmptyState>}
          <Pagination meta={resource.meta} onChange={page => setFilters(current => ({ ...current, page }))} />
        </RequestState>
      </section>

      {canWrite && <section className="panel">
        <h2>{editing ? 'Chỉnh sửa mã giảm giá' : 'Tạo mã giảm giá'}</h2>
        <form key={editing?.id || 'new'} onSubmit={submit}>
          <fieldset disabled={state.saving}>
            <FormField label="Mã" name="code" defaultValue={editing?.code || ''} maxLength={50} readOnly={Boolean(editing)} required
              hint={editing ? 'Mã cố định sau khi tạo.' : 'Dùng chữ cái, số, dấu gạch nối hoặc gạch dưới.'} />
            <FormField label="Phần trăm giảm (%)" name="discount_percent" type="number" min={1} max={100} defaultValue={editing?.discount_percent || ''} required />
            <FormField label="Số tiền giảm tối đa (VND)" name="max_discount_amount" inputMode="decimal" maxLength={13} defaultValue={editing?.max_discount_amount ?? ''} placeholder="Không giới hạn" />
            <FormField label="Tổng số lượt sử dụng" name="max_usage" inputMode="numeric" maxLength={10} defaultValue={editing?.max_usage ?? ''} placeholder="Không giới hạn" />
            <FormField label="Bắt đầu theo giờ Việt Nam" name="valid_from" type="datetime-local" step={1} defaultValue={datetimeInput(editing?.valid_from)} required />
            <FormField label="Kết thúc theo giờ Việt Nam" name="valid_until" type="datetime-local" step={1} defaultValue={datetimeInput(editing?.valid_until)} required />
            <FormField label="Trạng thái" name="status" as="select" defaultValue={editing?.status || 'active'}>
              <option value="active">Đang bật</option>
              <option value="inactive">Đã tắt</option>
            </FormField>
            <div className="button-row">
              <button className="button">{state.saving ? 'Đang lưu…' : 'Lưu mã'}</button>
              {editing && <button type="button" className="text-button" onClick={() => { setEditing(null); setState({}); }}>Hủy chỉnh sửa</button>}
            </div>
          </fieldset>
        </form>
      </section>}
    </div>
  </>;
}
