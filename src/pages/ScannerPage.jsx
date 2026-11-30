import { useSearchParams } from 'react-router-dom';
import EmergencyBanner from '../components/EmergencyBanner';
import Navbar from '../components/Navbar';
import UnifiedScanner from '../components/UnifiedScanner';
import Footer from '../components/Footer';

export default function ScannerPage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'url';

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1A202C] flex flex-col">
      <EmergencyBanner />
      <Navbar />
      <main className="flex-1">
        <UnifiedScanner initialTab={initialTab} />
      </main>
      <Footer />
    </div>
  );
}

