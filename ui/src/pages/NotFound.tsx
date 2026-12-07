import { Link } from 'react-router';
import { Button } from 'src/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-4 text-center">
      <h1 className="text-6xl font-semibold text-primary">404</h1>
      <p className="text-muted-foreground">Halaman tidak ditemukan.</p>
      <Button asChild>
        <Link to="/">Ke Dashboard</Link>
      </Button>
    </div>
  );
}
