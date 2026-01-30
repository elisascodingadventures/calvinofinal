import Link from 'next/link';

export default function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="max-w-2xl mx-auto px-4 text-center">
        <h1 className="font-bold text-neutral-100 mb-12">
          Six Memos for the Next Millennium
        </h1>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <Link 
            href="/view"
            className="group p-8 bg-neutral-900 border border-neutral-700 hover:border-neutral-500 transition-all"
          >
            <h2 className="font-bold text-neutral-100">Explore the first five</h2>
          </Link>
          
          <Link 
            href="/create"
            className="group p-8 bg-neutral-900 border border-neutral-700 hover:border-neutral-500 transition-all"
          >
            <h2 className="font-bold text-neutral-100">Write 'Consistency'</h2>
          </Link>
        </div>
      </div>
    </div>
  );
}
