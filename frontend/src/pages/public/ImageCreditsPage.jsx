import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import destinationFilms from '../../data/destination-films.json';
import { usePageMeta } from '../../hooks/usePageMeta';

function CreditLinks({ source, license, licenseUrl, changes, label }) {
  return (
    <>
      <p><a href={source} target="_blank" rel="noreferrer">{label} trên Wikimedia Commons</a></p>
      <p><a href={licenseUrl} target="_blank" rel="noreferrer">{license}</a></p>
      <small>{changes}</small>
    </>
  );
}

/** Ghi công cho ảnh, video và ảnh bìa trích từ video. */
export function ImageCreditsPage() {
  const [images, setImages] = useState([]);
  const [error, setError] = useState('');
  const { hash } = useLocation();

  usePageMeta({
    title: 'Nguồn ảnh và video | Hành Trình',
    description: 'Tác giả, nguồn và giấy phép của các ảnh và video điểm đến trên website.',
    path: '/image-credits',
    index: false
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/image-credits.json', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Không tải được nguồn ảnh.');
        return response.json();
      })
      .then(setImages)
      .catch(error => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (hash.startsWith('#film-')) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <div className="container page-space">
      <h1>Nguồn ảnh và video</h1>
      <section className="film-credits" aria-labelledby="film-credits-title">
        <h2 id="film-credits-title">Video điểm đến</h2>
        <div className="credits-grid">
          {destinationFilms.map(film => (
            <article className="panel" key={film.id} id={'film-' + film.id}>
              <img src={film.poster} alt="" loading="lazy" />
              <h3>{film.title}</h3>
              <p>{film.originalTitle} · {film.author}</p>
              <CreditLinks {...film} label="Video gốc" />
            </article>
          ))}
        </div>
      </section>
      <section aria-labelledby="image-credits-title">
        <h2 id="image-credits-title">Ảnh điểm đến</h2>
        {error && <p role="alert">{error}</p>}
        <div className="credits-grid">
          {images.map(item => (
            <article className="panel" key={item.key}>
              <img src={item.image} alt="" loading="lazy" />
              <h3>{item.title.replace(/^File:/, '')}</h3>
              <p>Tác giả {item.author}</p>
              <CreditLinks {...item} label="Ảnh gốc" />
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
