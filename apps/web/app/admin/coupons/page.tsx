import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { when } from '@/lib/format';
import { AdminForm } from '../admin-form';

export const metadata: Metadata = { title: 'Coupons' };

interface Coupon { id: string; code: string; type: string; value: number; maxRedemptions: number | null; perUserLimit: number; validUntil: string | null; planCodes: string[]; active: boolean; redemptions: number }
const describe = (c: Coupon) => c.type === 'PERCENT' ? `${c.value}% off` : c.type === 'FIXED_AMOUNT' ? `Rs ${(c.value / 100).toLocaleString('en-PK')} off` : `${c.value} bonus minutes`;

export default async function AdminCoupons() {
  const { items } = await api<{ items: Coupon[] }>('/v1/admin/coupons');
  return (
    <>
      <div className="page-head"><div><h1 className="title">Coupons</h1></div></div>
      <div className="two-col">
        <section className="panel" aria-labelledby="new-h">
          <div className="panel-head"><h2 className="h3" id="new-h">New coupon</h2></div>
          <div className="panel-body">
            <AdminForm op="createCoupon" submit="Create coupon">
              <label className="field"><span>Code</span><input className="input" name="code" required pattern="[A-Za-z0-9_-]{3,40}" /></label>
              <label className="field"><span>Type</span><select className="input" name="type"><option value="PERCENT">Percent off</option><option value="FIXED_AMOUNT">Amount off (paisa)</option><option value="BONUS_MINUTES">Bonus minutes</option></select></label>
              <label className="field"><span>Value</span><input className="input" name="value" type="number" min="1" required /></label>
              <label className="field"><span>Maximum uses (blank for no limit)</span><input className="input" name="maxRedemptions" type="number" min="1" /></label>
              <label className="field"><span>Plans (comma-separated codes, blank for all)</span><input className="input" name="planCodes" placeholder="pro_monthly, pack_3h" /></label>
              <label className="field"><span>Valid until</span><input className="input" name="validUntil" type="date" /></label>
            </AdminForm>
          </div>
        </section>
        <section className="panel" aria-labelledby="list-h">
          <div className="panel-head"><h2 className="h3" id="list-h">Coupons</h2></div>
          {items.length ? <ul className="doc-list">{items.map((c) => (
            <li key={c.id}>
              <div><b>{c.code}</b> <span className={c.active ? 'tag tag-leaf' : 'tag tag-plain'}>{c.active ? 'active' : 'off'}</span><div className="small muted">{describe(c)} · used {c.redemptions}{c.maxRedemptions ? ` of ${c.maxRedemptions}` : ''} · {c.planCodes.length ? c.planCodes.join(', ') : 'all plans'}{c.validUntil ? ` · until ${when(c.validUntil)}` : ''}</div></div>
              <span />
              <AdminForm op="couponState" hidden={{ couponId: c.id, state: c.active ? 'disable' : 'enable' }} submit={c.active ? 'Turn off' : 'Turn on'} />
            </li>
          ))}</ul> : <p className="panel-body muted">No coupons yet.</p>}
        </section>
      </div>
    </>
  );
}
