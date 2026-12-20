import { Link } from 'react-router-dom';
import './NotFoundPage.css';

export default function NotFoundPage() {
  return (
    <main className="notfound">
      <div className="notfound__code">404</div>
      <h1 className="notfound__title">页面走丢了</h1>
      <p className="notfound__desc">你访问的页面不存在，可能地址输错了或页面已被移动。</p>
      <Link className="btn btn--primary" to="/">返回首页</Link>
    </main>
  );
}
