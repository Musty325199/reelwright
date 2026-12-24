for i in 1 2 3 4 5 6 7 8; do python3 dl.py list.txt; [ $(ls img | grep -vc json) -ge 19 ] && break; sleep 45; done
