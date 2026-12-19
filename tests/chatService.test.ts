import {retrieveReply} from '../front-end/src/services/chatService';
import type {Analysis} from '../front-end/src/types';
const record:Analysis={id:'abc-123',text:'A claim about solar energy',score:0,verdict:'Unverified',signals:{source:0,factdb:0,linguistic:0,clickbait:0},phrases:[],sources:[],ts:1,status:'demo',explanation:'No evidence',confidence:null};
test('retrieves original record by ID',()=>{expect(retrieveReply('abc-123',[record],[]).resultId).toBe(record.id);});
test('does not invent missing records',()=>{expect(retrieveReply('unknown',[],[]).resultId).toBeUndefined();});
test('ambiguous follow-up requests clarification',()=>{expect(retrieveReply('that news',[record,{...record,id:'other'}],[]).text).toContain('Which');});
