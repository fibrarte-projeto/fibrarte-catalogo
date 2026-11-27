import {BananaLeafDecoration} from './BananaLeafDecoration';
/** Shared public introduction: one set of typography, spacing and decorative bounds. */
export function PublicIntro({id,title,eyebrow,description}:{id:string;title:string;eyebrow:string;description:string}){
 return <section className="d1-intro" aria-labelledby={id}><div><p className="d1-eyebrow">{eyebrow}</p><h1 id={id}>{title}<span>.</span></h1><p>{description}</p></div><BananaLeafDecoration/></section>;
}
