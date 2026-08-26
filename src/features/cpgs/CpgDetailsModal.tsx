import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { CpgDetailsView } from './CpgDetailsView';

interface Props { cpgId: string; onClose: () => void }

export function CpgDetailsModal({ cpgId, onClose }: Props) {
  const [title, setTitle] = useState('CPG Details');

  return (
    <Modal title={title} onClose={onClose} wide footer={<button className="btn btn-outline" onClick={onClose}>Close</button>}>
      <CpgDetailsView cpgId={cpgId} onLoaded={cpg => setTitle(cpg.cpg_cpgname || 'CPG Details')} />
    </Modal>
  );
}
