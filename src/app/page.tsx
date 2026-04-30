import Link from 'next/link';
import { User, Wand2, Edit3, ArrowRight, FileText, Sparkles, Layers } from 'lucide-react';

export default function Home() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-16 sm:py-24">
      {/* Hero */}
      <div className="text-center mb-16">
        <div className="inline-flex items-center gap-2 bg-blue-50 text-blue-700 rounded-full px-4 py-1.5 text-sm font-medium mb-6">
          <Sparkles className="w-4 h-4" />
          Powered by Claude AI
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 mb-4 tracking-tight">
          Resumes that get you
          <span className="text-blue-600"> hired</span>
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Upload your materials, let AI understand your strengths, then generate
          tailored resumes and cover letters for any job—in seconds.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-8">
          <Link
            href="/profile"
            className="inline-flex items-center gap-2 bg-blue-600 text-white rounded-lg px-6 py-3 font-medium hover:bg-blue-700 transition-colors"
          >
            Get started <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/generate"
            className="inline-flex items-center gap-2 bg-white text-gray-700 rounded-lg px-6 py-3 font-medium border border-gray-300 hover:bg-gray-50 transition-colors"
          >
            Generate a resume
          </Link>
        </div>
      </div>

      {/* Steps */}
      <div className="grid sm:grid-cols-3 gap-6">
        <StepCard
          step="01"
          icon={<User className="w-6 h-6" />}
          title="Build Your Profile"
          description="Upload your existing resume, LinkedIn URL, or any materials. AI extracts and understands your full career story."
          href="/profile"
          color="blue"
        />
        <StepCard
          step="02"
          icon={<Wand2 className="w-6 h-6" />}
          title="Generate Documents"
          description="Paste a job description or URL. Get a tailored resume, cover letter, or intro email optimized for that specific role."
          href="/generate"
          color="purple"
        />
        <StepCard
          step="03"
          icon={<Edit3 className="w-6 h-6" />}
          title="Refine & Export"
          description="Choose your template style, edit inline, or ask AI to make specific changes. Export when you're happy."
          href="/editor"
          color="green"
        />
      </div>

      {/* Features */}
      <div className="mt-16 grid sm:grid-cols-2 gap-4">
        {[
          { icon: <FileText className="w-5 h-5" />, title: 'PDF, images, text', desc: 'Upload any format—we handle parsing' },
          { icon: <Sparkles className="w-5 h-5" />, title: 'ATS optimized', desc: 'Keywords matched to each job description' },
          { icon: <Layers className="w-5 h-5" />, title: '4 template styles', desc: 'Modern, Classic, Minimal, Creative' },
          { icon: <Wand2 className="w-5 h-5" />, title: 'AI-assisted editing', desc: 'Ask AI to rewrite any section instantly' },
        ].map((f, i) => (
          <div key={i} className="flex items-start gap-3 p-4 bg-white rounded-xl border border-gray-200">
            <span className="text-blue-600 mt-0.5">{f.icon}</span>
            <div>
              <h3 className="font-semibold text-gray-900 text-sm">{f.title}</h3>
              <p className="text-gray-500 text-sm">{f.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StepCard({
  step, icon, title, description, href, color,
}: {
  step: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  href: string;
  color: 'blue' | 'purple' | 'green';
}) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    purple: 'bg-purple-50 text-purple-600 border-purple-100',
    green: 'bg-green-50 text-green-600 border-green-100',
  };

  return (
    <Link href={href} className="group block bg-white rounded-xl border border-gray-200 p-6 hover:border-gray-300 hover:shadow-sm transition-all">
      <div className={`inline-flex p-2.5 rounded-lg border ${colors[color]} mb-4`}>
        {icon}
      </div>
      <div className="text-xs font-bold text-gray-400 mb-1">{step}</div>
      <h2 className="font-semibold text-gray-900 mb-2">{title}</h2>
      <p className="text-sm text-gray-600 leading-relaxed">{description}</p>
      <div className="flex items-center gap-1 text-sm font-medium text-gray-500 mt-4 group-hover:text-gray-700 transition-colors">
        Open <ArrowRight className="w-3.5 h-3.5" />
      </div>
    </Link>
  );
}
