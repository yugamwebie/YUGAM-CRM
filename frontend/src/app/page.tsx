import { PipelineBoard } from '@/components/pipeline/PipelineBoard';

const sampleColumns = [
  {
    id: 'new-lead',
    name: 'New Lead',
    colorCode: '#1D67D8',
    leads: [
      {
        id: 'l1',
        firstName: 'Anita',
        lastName: 'Verma',
        company: 'ABC Corp',
        phone: '+15551234567',
        assignedTo: { id: 'u1', name: 'Rahul Sharma' },
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'l2',
        firstName: 'Rajesh',
        lastName: 'Iyer',
        company: 'XYZ Ltd',
        phone: '+15550000001',
        assignedTo: { id: 'u2', name: 'Anita Rao' },
        updatedAt: new Date().toISOString(),
      },
    ],
  },
  {
    id: 'contacted',
    name: 'Contacted',
    colorCode: '#2563EB',
    leads: [],
  },
  {
    id: 'qualified',
    name: 'Qualified',
    colorCode: '#13B981',
    leads: [],
  },
  {
    id: 'proposal',
    name: 'Proposal Sent',
    colorCode: '#6D4AFF',
    leads: [],
  },
  {
    id: 'closed',
    name: 'Closed',
    colorCode: '#F04D4D',
    leads: [],
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen p-6 md:p-10">
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-6 rounded-[32px] bg-[linear-gradient(135deg,#081A30_0%,#0F2747_62%,#163763_100%)] p-8 text-white shadow-panel">
          <p className="text-sm uppercase tracking-[0.45em] text-orange-soft">Smart CRM</p>
          <h1 className="mt-3 text-4xl font-semibold">Lead & Sales Command Center</h1>
          <p className="mt-3 max-w-3xl text-sm text-slate-200">
            Navy blue operations shell with vibrant orange action cues, optimized for high-volume lead routing and sales visibility.
          </p>
        </div>

        <PipelineBoard queryKey={['pipeline-board']} columns={sampleColumns} />
      </div>
    </main>
  );
}
