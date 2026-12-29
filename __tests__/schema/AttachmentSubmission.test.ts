import {submissionErrors} from '../../src/schema/field-model';

it('only submits an opaque attachment ID or an optional empty field',()=>{
  const body={type:'file_upload',id:'document',bind:'$state.proof'};
  const check=(proof:unknown)=>submissionErrors(body,{attachment:'$state.proof'},{proof});
  for(const value of [null,'file:///private','data:image/png;base64,AAAA',{uri:'secret'},[42]]){
    expect(check(value).document).toBeDefined();
  }
  for(const value of [undefined,'','att_123-456']) expect(check(value)).toEqual({});
  expect(submissionErrors(body,{quantity:'$state.quantity'},{proof:null})).toEqual({});
});
