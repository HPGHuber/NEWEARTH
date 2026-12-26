/* Abstimmungsmodell: Enthaltungen zählen als Gegenstimmen */
(function(){
  var f=document.getElementById('tk-vote');if(!f)return;
  var yes=f.elements.yes,no=f.elements.no,out=f.querySelector('output'),bar=f.querySelector('.tk-bar'),t=f.dataset;
  function run(e){
    var y=+yes.value,n=+no.value;
    if(y+n>100){if(e&&e.target===no){y=100-n;yes.value=y;}else{n=100-y;no.value=n;}}
    var major=f.elements.kind.value==='75',ok=major?y>=75:y>50;
    f.querySelector('[data-v=yes]').textContent=y;f.querySelector('[data-v=no]').textContent=n;f.querySelector('[data-v=abs]').textContent=100-y-n;
    bar.children[0].style.width=y+'%';bar.children[1].style.width=n+'%';bar.children[2].style.left=(major?75:50)+'%';
    out.textContent=ok?t.pass:(major?t.fail75:t.fail50);
  }
  f.addEventListener('input',run);f.addEventListener('submit',function(e){e.preventDefault();});run();
})();
