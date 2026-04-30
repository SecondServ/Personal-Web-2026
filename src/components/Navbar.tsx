'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileText, User, Wand2, Edit3 } from 'lucide-react';

const links = [
  { href: '/profile', label: 'My Profile', icon: User },
  { href: '/generate', label: 'Generate', icon: Wand2 },
  { href: '/editor', label: 'Editor', icon: Edit3 },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <nav className="border-b border-gray-200 bg-white sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between h-14">
        <Link href="/" className="flex items-center gap-2 font-semibold text-gray-900">
          <FileText className="w-5 h-5 text-blue-600" />
          <span>ResumeCraft</span>
        </Link>
        <div className="flex items-center gap-1">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                pathname.startsWith(href)
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
