import { Toaster } from 'sonner';
import { TooltipProvider } from './components/ui/tooltip.jsx';
import { WalletProvider } from './lib/wallet-context.jsx';
import { useHashRoute } from './lib/router.js';
import { Navbar } from './components/Navbar.jsx';
import { Footer } from './components/Footer.jsx';
import Landing from './pages/Landing.jsx';
import AppHome from './pages/AppHome.jsx';
import NewJob from './pages/NewJob.jsx';
import JobPage from './pages/Job.jsx';
import Proof from './pages/Proof.jsx';

function Routes() {
  const path = useHashRoute();
  const app = path.startsWith('/app') || path.startsWith('/job') || path.startsWith('/new');
  let page;
  if (path.startsWith('/proof')) page = <Proof />;
  else if (path.startsWith('/job/')) page = <JobPage id={path.split('/')[2]} />;
  else if (path.startsWith('/new')) page = <NewJob />;
  else if (path.startsWith('/app')) page = <AppHome />;
  else page = <Landing />;
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute -top-40 right-[-10%] h-[620px] w-[620px] rounded-full bg-gold-500/[0.09] blur-[120px]" />
        <div className="absolute top-[40%] left-[-15%] h-[520px] w-[520px] rounded-full bg-violet-500/[0.07] blur-[120px]" />
      </div>
      <Navbar app={app} />
      <main>{page}</main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <WalletProvider>
      <TooltipProvider>
        <Routes />
        <Toaster theme="dark" position="bottom-right" richColors closeButton toastOptions={{ style: { background: 'hsl(222 16% 9%)', border: '1px solid rgba(255,255,255,.08)' } }} />
      </TooltipProvider>
    </WalletProvider>
  );
}
