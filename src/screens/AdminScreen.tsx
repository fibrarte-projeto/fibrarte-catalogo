// Compatibilidade com importações antigas; os formatos são os mesmos de Configurações.
import type {Product,AppScreen} from '../types';
import {CatalogDataExportCard} from '../components/CatalogDataExportCard';
export function AdminScreen({allPieces}:{allPieces:Product[];onNavigate?:(screen:AppScreen)=>void;onDeletePiece?:(id:string,expectedUpdatedAt?:number)=>Promise<void>;artisans?:unknown[];onDeleteArtisan?:(id:string)=>Promise<void>}){
 return <CatalogDataExportCard pieces={allPieces} ready/>;
}
