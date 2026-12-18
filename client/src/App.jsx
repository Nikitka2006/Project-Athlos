import { useEffect } from 'react';
import { Footer, Header } from './components/Layout.jsx';
import { matchRoute, useRoute } from './lib/router.jsx';
import { AuthProvider } from './state/auth.jsx';
import { CartProvider } from './state/cart.jsx';
import { CatalogProvider } from './state/catalog.jsx';
import { ToastProvider } from './state/toast.jsx';
import Account from './pages/Account.jsx';
import Admin from './pages/Admin.jsx';
import Cart from './pages/Cart.jsx';
import Catalog from './pages/Catalog.jsx';
import Category from './pages/Category.jsx';
import Home from './pages/Home.jsx';
import Info from './pages/Info.jsx';
import Login from './pages/Login.jsx';
import NotFound from './pages/NotFound.jsx';
import Points from './pages/Points.jsx';
import Product from './pages/Product.jsx';
import Register from './pages/Register.jsx';

const Sale = () => <Category sale />;

// Адрес (после #) -> страница
const routes = [
  ['/', Home],
  ['/catalog', Catalog],
  ['/category/:slug', Category],
  ['/sale', Sale],
  ['/product/:id', Product],
  ['/cart', Cart],
  ['/login', Login],
  ['/register', Register],
  ['/account', Account],
  ['/admin', Admin],
  ['/points', Points],
  ['/info', Info],
  ['/info/:section', Info]
];

function Shell() {
  const route = useRoute();
  const match = matchRoute(route.path, routes);
  const Page = match ? match.Component : NotFound;
  useEffect(() => { document.documentElement.dataset.ready = '1'; }, []); // для замеров скорости: приложение запустилось
  return (
    <>
      <a className="skip-link" href="#main">Перейти к содержимому</a>
      <Header route={route} />
      <Page params={match ? match.params : {}} query={route.query} />
      <Footer />
    </>
  );
}

// Состояние, общее для всего приложения, живёт в провайдерах: уведомления, категории, пользователь, корзина
export default function App() {
  return (
    <ToastProvider>
      <CatalogProvider>
        <AuthProvider>
          <CartProvider>
            <Shell />
          </CartProvider>
        </AuthProvider>
      </CatalogProvider>
    </ToastProvider>
  );
}
