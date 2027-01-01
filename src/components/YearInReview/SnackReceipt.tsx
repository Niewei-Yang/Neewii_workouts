import { useReviewText } from './language';
import { useState } from 'react';
import polyline from '@mapbox/polyline';
import type { Activity } from '@/utils/utils';
import { km, hours, time, climb, routeProjection, type Report } from './review';
import './snack.css';

// Matched payments in yuan. Friends covered the named rides without a payment.
const visits: Record<number, { yuan?: number; memory: string }> = {
  17835003269: { memory: '早上七点出门。今年第一次把肉夹馍写进骑行记录。' },
  17911303499: { memory: '差一分钟就十点了才出发。这顿算早饭，还是午饭？' },
  17945224484: { memory: '四月最冷的那趟，5.1℃ 也没耽误我去吃早饭。' },
  18247226666: {
    yuan: 15,
    memory: '整年唯一一笔 15 元。那天是不是换了个口味？',
  },
  18286350308: {
    yuan: 16,
    memory: '春天最后一趟写了「肉夹馍」的骑行。再写就是九月了。',
  },
  19056393761: {
    yuan: 16,
    memory: '先去隔壁商店补给，45 秒后又付了肉夹馍的钱。',
  },
  19263464341: {
    yuan: 16,
    memory: '同样写着「晨间长陵村骑行」，这回付钱已是 11:22。',
  },
  20359217799: {
    yuan: 16,
    memory: '上午吃个肉夹馍，下午和黎哥跑过了今年的第 500 公里。',
  },
  20629540762: {
    yuan: 16,
    memory: '一个人骑了快 79 公里。先付肉夹馍的钱，又顺路去了隔壁商店。',
  },
  20669808501: {
    yuan: 16,
    memory: '上午吃肉夹馍，下午把 5K 纪录刷到了 21:32。',
  },
  20683381532: {
    yuan: 32,
    memory: '这次可能还帮黎哥点了一份。上午骑满六千，下午跑满六百。真休闲。',
  },
  20890220107: {
    yuan: 16,
    memory: '山顶有小雪。11:44，账单里又多了一笔熟悉的 16 元。',
  },
};
export function isSnackRide(item: Activity) {
  return item.name.includes('肉夹馍') || visits[item.run_id]?.yuan != null;
}

export function snackTotal(rides: Activity[]) {
  return rides.reduce((sum, i) => sum + (visits[i.run_id]?.yuan ?? 0), 0);
}

const stop = [40.2954, 116.24725];

function SnackRoutes({
  items,
  selected,
}: {
  items: Activity[];
  selected?: Activity;
}) {
  const { t } = useReviewText();
  const tracks = (selected ? [selected] : items).map((item) => {
    const line = polyline.decode(item.summary_polyline || '');
    const stride = Math.max(1, Math.ceil(line.length / 900));
    return {
      item,
      points: line.filter((_, i) => i % stride === 0 || i === line.length - 1),
    };
  });
  const project = routeProjection([stop, ...tracks.flatMap((t) => t.points)]);
  const marker = project(stop);
  const right = parseFloat(marker) < 160;
  const halfWidth = Math.max(
    100,
    ...tracks.flatMap((t) =>
      t.points.map((p) => Math.abs(parseFloat(project(p)) - 160) + 10)
    )
  );
  return (
    <svg
      className="yr-snack-map"
      viewBox={[160 - halfWidth, 0, halfWidth * 2, 240].join(' ')}
      role="img"
      aria-label={selected ? t(selected.name) : t('昌顺马记骑行轨迹')}
    >
      {tracks.map(({ item, points }, i) => {
        const extra = !item.name.includes('肉夹馍');
        const active = item === selected;
        return (
          <path
            key={item.run_id}
            d={'M' + points.map(project).join(' ')}
            pathLength="1"
            fill="none"
            stroke={active || extra ? 'var(--lime)' : 'var(--accent)'}
            opacity={active ? 1 : extra ? 0.95 : 0.65}
            style={{
              strokeWidth: active ? 2.6 : 1.55,
              animationDelay: selected
                ? '0s'
                : (extra ? 0.65 : 0) + i * 0.055 + 's',
            }}
          />
        );
      })}
      <g transform={'translate(' + marker + ')'}>
        <circle r="9" fill="var(--lime)" opacity=".22" />
        <circle r="4.5" fill="var(--lime)" stroke="#171717" strokeWidth="1.6" />
        <text
          x={right ? 10 : -10}
          y="4"
          textAnchor={right ? 'start' : 'end'}
          stroke="#1e1e1e"
          strokeWidth="3"
          paintOrder="stroke"
          fill="white"
          fontSize="14"
        >
          {t('昌顺马记')}
        </text>
      </g>
    </svg>
  );
}

export function SnackReceipt({ r }: { r: Report }) {
  const { fixed, t, fr, date, fmt, ja } = useReviewText();
  const paid = r.rides.filter((i) => visits[i.run_id]?.yuan != null);
  const all = r.rides.filter(isSnackRide);
  const [selected, pick] = useState<Activity>();
  const total = snackTotal(paid);
  return (
    <div className="yr-snack">
      <div className="yr-snack-title">
        <h2>{t('吃个肉夹馍')}</h2>
        <span>
          {t('配送费 0 元，')}
          <wbr />
          {t('就是自提有点远。')}
        </span>
      </div>
      <div className="yr-receipt">
        <div className="yr-slip-title">
          <strong>{t('昌顺马记')}</strong>
          <span>
            {r.year} /{' '}
            {fr ? 'Ticket annuel' : ja ? '年間レシート' : '年度消费小票'}
          </span>
        </div>
        <div className="yr-slip-list">
          {all.map((item) => {
            const amount = visits[item.run_id]?.yuan;
            return (
              <button
                type="button"
                key={item.run_id}
                aria-pressed={selected === item}
                data-extra={!r.snacks.includes(item)}
                onClick={() => pick(selected === item ? undefined : item)}
              >
                <time>{date(item)}</time>
                <span>{t(item.name)}</span>
                <b className={amount == null ? 'yr-treat' : undefined}>
                  {amount == null ? t('朋友请客') : '¥' + fixed(amount, 2)}
                </b>
              </button>
            );
          })}
        </div>
        <div className="yr-slip-total">
          {ja ? (
            <>
              <span>支払合計 · {paid.length}件</span>
            </>
          ) : fr ? (
            <>
              <span>Total · {paid.length} achats</span>
            </>
          ) : (
            <>
              <span>实付合计 · {paid.length} 笔</span>
            </>
          )}
          <b>¥{fixed(total, 2)}</b>
        </div>
        <div className="yr-slip-data">
          {ja ? (
            <>
              <span>ライド{all.length}回</span>
            </>
          ) : fr ? (
            <>
              <span>{all.length} sorties</span>
            </>
          ) : (
            <>
              <span>骑行 {all.length} 趟</span>
            </>
          )}
          <span>
            {fixed(km(all), 2)} km · {time(Math.round(hours(all) * 3600))} · ↑
            {fmt(climb(all))} m
          </span>
        </div>
        <div className="yr-slip-end">
          {ja ? (
            <>送料 ¥0.00 / 店頭受け取り</>
          ) : fr ? (
            <>Livraison 0 ¥ · Retrait sur place</>
          ) : (
            <> 配送费 ¥0.00&emsp; /&emsp; 配送方式&emsp;自提</>
          )}
        </div>
      </div>
      <div className="yr-snack-panel">
        <SnackRoutes key={selected?.run_id} items={all} selected={selected} />
        <div className="yr-snack-story" aria-live="polite">
          {selected ? (
            <div key={selected.run_id}>
              <strong>
                {date(selected)} · {t(selected.name)}
              </strong>
              <div>
                {fixed(selected.distance / 1000, 2)} km ·{' '}
                {selected.moving_time.split('.')[0]} · ↑
                {fmt(selected.elevation_gain || 0)} m
              </div>
              <p>{t(visits[selected.run_id]?.memory ?? '')}</p>
            </div>
          ) : (
            <div className="yr-snack-intro">
              <p>
                {ja ? (
                  <>{r.snacks.length}回は「肉夾饃」と記録した。</>
                ) : fr ? (
                  <>{r.snacks.length} sorties mentionnent un roujiamo.</>
                ) : (
                  <> 有 {r.snacks.length} 趟，我写了「肉夹馍」。</>
                )}
                <br />
                {ja ? (
                  <>残りの{all.length - r.snacks.length}回は書かなかった。</>
                ) : fr ? (
                  <>Pour les {all.length - r.snacks.length} autres, rien.</>
                ) : (
                  <> 还有 {all.length - r.snacks.length} 趟，我没写。</>
                )}
              </p>
              <strong>{t('但微信支付记得。')}</strong>
              <div>
                {ja ? (
                  <>
                    自腹{paid.length}回 · おごり{all.length - paid.length}回
                  </>
                ) : fr ? (
                  <>
                    {paid.length} payés · {all.length - paid.length} offerts
                  </>
                ) : (
                  <>
                    自付 {paid.length} 次 · 朋友请客 {all.length - paid.length}{' '}
                    次
                  </>
                )}
              </div>
              <div>{t('点选记录，查看当天的路线。')}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
