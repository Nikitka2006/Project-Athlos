// Банка-товар, нарисованная на CSS
export default function Tub({ h = 170 }) {
  return <div className="tub" style={{ '--h': h + 'px' }}><span>ATHLOS</span></div>;
}
