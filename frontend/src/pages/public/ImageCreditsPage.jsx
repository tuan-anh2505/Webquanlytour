import { useEffect, useState } from 'react';
import { usePageMeta } from '../../hooks/usePageMeta';
/** Ghi công ảnh theo CC BY/CC BY-SA, gồm nguồn gốc, giấy phép và cách cắt khung. */
export function ImageCreditsPage() {
  const [images, setImages] = useState([]), [error,setError] = useState('');
  usePageMeta({ title: 'Nguồn ảnh | Hành Trình', description: 'Tác giả, nguồn và giấy phép của các ảnh điểm đến trên website.', path: '/image-credits', index: false });
  useEffect(() => { const controller = new AbortController(); fetch('/image-credits.json', { signal: controller.signal }).then(response => { if (!response.ok) throw new Error('Không tải được nguồn ảnh.'); return response.json(); }).then(setImages).catch(error => { if (!controller.signal.aborted) setError(error.message); }); return () => controller.abort(); }, []);
  return <div className="container page-space"><span className="eyebrow">GHI CÔNG TÁC GIẢ</span><h1>Nguồn ảnh điểm đến</h1><p>Ảnh minh họa điểm đến, không thể hiện cam kết phòng, tàu hoặc cảnh quan theo mùa của tour. Các file ảnh giữ giấy phép gốc; giao diện cắt khung bằng CSS.</p>{error && <p role="alert">{error}</p>}<div className="credits-grid">{images.map(item => <article className="panel" key={item.key}><img src={item.image} alt={item.title.replace(/^File:/,'')} loading="lazy" /><h2>{item.title.replace(/^File:/,'')}</h2><p>Tác giả: {item.author}</p><p><a href={item.source} target="_blank" rel="noreferrer">Ảnh gốc trên Wikimedia Commons ↗</a></p><p><a href={item.licenseUrl} target="_blank" rel="noreferrer">{item.license}</a></p><small>{item.changes}</small></article>)}</div></div>;
}
