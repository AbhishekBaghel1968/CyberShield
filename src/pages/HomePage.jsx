import EmergencyBanner from '../components/EmergencyBanner';
import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import UnifiedScanner from '../components/UnifiedScanner';
import About from '../components/About';
import Footer from '../components/Footer';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#080d18] text-slate-100 flex flex-col font-sans">
      <EmergencyBanner />
      <Navbar />

      <main className="flex-1">
        <Hero />
        <UnifiedScanner />
        <About />
      </main>

      <Footer />
    </div>
  );
}
