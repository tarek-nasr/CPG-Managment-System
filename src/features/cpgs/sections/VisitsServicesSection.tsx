import { useEffect, useState } from 'react';
import { Cpg_servicesesModel, Opd_servicesService, Opd_ksaservicesesService } from '../../../generated';
import { SearchableSelect } from '../../../components/SearchableSelect';
import { PicklistSelect } from '../../../components/PicklistSelect';
import { IconPlus, IconTrash, IconLayers } from '../../../components/icons';
import { SectionHeader } from '../../../components/SectionHeader';
import { REGION_EGY, REGION_KSA, nextKey, type CpgFormState, type ServiceFormState, type VisitFormState } from '../cpgFormTypes';

interface Props {
  value: CpgFormState;
  onChange: (patch: Partial<CpgFormState>) => void;
}

interface ProductOption { id: string; label: string; sublabel?: string; category?: string }

export function VisitsServicesSection({ value, onChange }: Props) {
  const [products, setProducts] = useState<ProductOption[]>([]);

  useEffect(() => {
    if (value.region === REGION_EGY) {
      Opd_servicesService.getAll({ select: ['opd_serviceid', 'opd_name', 'opd_productcategory'], top: 500 })
        .then(res => setProducts((res.data ?? []).map(p => ({ id: p.opd_serviceid, label: p.opd_name, category: p.opd_productcategory }))));
    } else if (value.region === REGION_KSA) {
      Opd_ksaservicesesService.getAll({ select: ['opd_ksaservicesid', 'opd_newcolumn', 'opd_servicename', 'opd_productcategory'], top: 500 })
        .then(res => setProducts((res.data ?? []).map(p => ({ id: p.opd_ksaservicesid, label: p.opd_servicename || p.opd_newcolumn, category: p.opd_productcategory }))));
    } else {
      setProducts([]);
    }
  }, [value.region]);

  const totalServices = value.visits.reduce((sum, v) => sum + v.services.length, 0);

  function addVisit() {
    const order = value.visits.length + 1;
    const visit: VisitFormState = { key: nextKey('visit'), name: `Visit ${order}`, order, services: [] };
    onChange({ visits: [...value.visits, visit] });
  }

  function removeVisit(key: string) {
    const remaining = value.visits.filter(v => v.key !== key).map((v, idx) => ({ ...v, order: idx + 1, name: v.id ? v.name : `Visit ${idx + 1}` }));
    onChange({ visits: remaining });
  }

  function updateVisit(key: string, patch: Partial<VisitFormState>) {
    onChange({ visits: value.visits.map(v => v.key === key ? { ...v, ...patch } : v) });
  }

  function addService(visitKey: string) {
    const service: ServiceFormState = { key: nextKey('service'), serviceName: `Service ${totalServices + 1}` };
    updateVisit(visitKey, { services: [...(value.visits.find(v => v.key === visitKey)?.services ?? []), service] });
  }

  function removeService(visitKey: string, serviceKey: string) {
    const visit = value.visits.find(v => v.key === visitKey);
    if (!visit) return;
    updateVisit(visitKey, { services: visit.services.filter(s => s.key !== serviceKey) });
  }

  function updateService(visitKey: string, serviceKey: string, patch: Partial<ServiceFormState>) {
    const visit = value.visits.find(v => v.key === visitKey);
    if (!visit) return;
    updateVisit(visitKey, { services: visit.services.map(s => s.key === serviceKey ? { ...s, ...patch } : s) });
  }

  function onProductChange(visitKey: string, serviceKey: string, productId: string | undefined) {
    const product = products.find(p => p.id === productId);
    updateService(visitKey, serviceKey, { productId, categoryPreview: product?.category });
  }

  return (
    <div className="bento accent-green">
      <SectionHeader
        icon={<IconLayers />}
        iconClass="cis-green"
        title="Visits & Services"
        caption="Add each visit in the care pathway, then the services delivered within it"
        action={value.visits.length > 0 ? <button className="btn btn-primary btn-sm" onClick={addVisit}><IconPlus /> Add Visit</button> : undefined}
      />
      {!value.region && <div className="hint-box warn" style={{ marginBottom: 12 }}>Select a Region in Basic Information to enable the product picker.</div>}

      {value.visits.length === 0 && (
        <div className="empty-inline">
          <span className="empty-icon"><IconLayers /></span>
          <div className="empty-title">No visits yet</div>
          <div className="empty-sub">Add the first visit to start building this CPG's care pathway.</div>
          <button className="btn btn-primary btn-sm" onClick={addVisit}><IconPlus /> Add Visit</button>
        </div>
      )}

      {value.visits.map(visit => (
        <div className="repeat-block" key={visit.key}>
          <div className="repeat-block-hdr">
            <span className="name">{visit.name}</span>
            <button className="btn btn-ghost btn-sm btn-icon" onClick={() => removeVisit(visit.key)} title="Remove visit"><IconTrash /></button>
          </div>

          {visit.services.map(service => (
            <div className="service-card" key={service.key}>
              <div className="service-card-hdr">
                <span className="name">{service.serviceName}</span>
                <button className="btn btn-ghost btn-sm btn-icon" onClick={() => removeService(visit.key, service.key)} title="Remove service"><IconTrash /></button>
              </div>
              <div className="form-grid-3">
                <PicklistSelect label="Needs" options={Cpg_servicesesModel.Cpg_servicesescpg_needs} value={service.needs} onChange={needs => updateService(visit.key, service.key, { needs })} />
                <SearchableSelect
                  label="Product"
                  options={products}
                  value={service.productId}
                  onChange={id => onProductChange(visit.key, service.key, id)}
                  disabled={!value.region}
                  placeholder={value.region ? 'Search product…' : 'Select a Region first'}
                />
                <PicklistSelect label="Gender" options={Cpg_servicesesModel.Cpg_servicesescpg_gender} value={service.gender} onChange={gender => updateService(visit.key, service.key, { gender })} />
                <div className="form-field">
                  <label className="field-lbl">Category</label>
                  <input className="field-input" disabled value={service.categoryPreview ?? ''} placeholder="Derived from Product" />
                </div>
                <div className="form-field">
                  <label className="field-lbl">Service Quantity</label>
                  <input type="number" className="field-input" value={service.quantity ?? ''} onChange={e => updateService(visit.key, service.key, { quantity: e.target.value ? Number(e.target.value) : undefined })} />
                </div>
                <PicklistSelect label="Frequency Unit" options={Cpg_servicesesModel.Cpg_servicesescpg_frequencyunit} value={service.frequencyUnit} onChange={frequencyUnit => updateService(visit.key, service.key, { frequencyUnit })} />
                <div className="form-field">
                  <label className="field-lbl">Frequency</label>
                  <input type="number" className="field-input" value={service.frequency ?? ''} onChange={e => updateService(visit.key, service.key, { frequency: e.target.value ? Number(e.target.value) : undefined })} />
                </div>
                <PicklistSelect label="Duration Unit" options={Cpg_servicesesModel.Cpg_servicesescpg_durationunit} value={service.durationUnit} onChange={durationUnit => updateService(visit.key, service.key, { durationUnit })} />
                <div className="form-field">
                  <label className="field-lbl">Duration</label>
                  <input type="number" className="field-input" value={service.duration ?? ''} onChange={e => updateService(visit.key, service.key, { duration: e.target.value ? Number(e.target.value) : undefined })} />
                </div>
              </div>
            </div>
          ))}

          <button className="btn btn-outline btn-sm" onClick={() => addService(visit.key)}><IconPlus /> Add Service</button>
        </div>
      ))}
    </div>
  );
}
