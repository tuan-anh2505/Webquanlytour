import { useId } from 'react';
import { Link } from 'react-router-dom';
import destinationFilms from '../data/destination-films.json';
import './DestinationFilms.css';

/** Tìm video theo tên điểm đến, bao gồm tour kết hợp như Đà Nẵng – Hội An. */
function filmsForDestination(destination) {
  if (typeof destination !== 'string' || !destination.trim()) return [];
  const location = destination.normalize('NFC').toLocaleLowerCase('vi');
  return destinationFilms.filter(film => location.includes(film.destination.toLocaleLowerCase('vi')));
}

function FilmCard({ film }) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <article className="destination-film-card">
      <video
        controls
        playsInline
        preload="none"
        poster={film.poster}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <source src={film.src} type="video/mp4" />
        <a href={film.src}>Tải video</a>
      </video>
      <div className="destination-film-copy">
        <h3 id={titleId}>{film.title}</h3>
        <p id={descriptionId}>{film.description}</p>
        <Link className="text-button" to={'/image-credits#film-' + film.id}>Nguồn video</Link>
      </div>
    </article>
  );
}

/** Trang chủ giới thiệu các video, trang tour chỉ chiếu cảnh của đúng điểm đến. */
export function DestinationFilms({ destination }) {
  const titleId = useId();
  const isTour = destination !== undefined;
  const films = isTour ? filmsForDestination(destination) : destinationFilms;
  if (!films.length) return null;

  const classes = isTour ? 'destination-films destination-films--tour' : 'container destination-films';
  const title = isTour ? 'Video điểm đến' : 'Việt Nam qua những thước phim';

  return (
    <section className={classes} aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      <div className="destination-film-grid">
        {films.map(film => <FilmCard key={film.id} film={film} />)}
      </div>
    </section>
  );
}
