from math import sqrt as sqrt
import os
import scipy.stats as stat

while True:
    print('\n ')
    print('ALRIGHT...ALRIGHT... ALRIGHT... LET\'S GET THE HYPOTHESIS GAME STARTED!! \n')

    while True:
        samp_size = input('NOW... FIRST THINGS FIRST: please provide your sample size:',)
        if not samp_size.isdigit() or int(samp_size) == 0:
            print('Please provide only a POSITIVE WHOLE NUMBER value for SAMPLE SIZE')
            continue
        samp_size = int(samp_size)
        break 

    while True:
        samp_mean = input('\n SAMPLE SIZE DONE, NOW: please provide your SAMPLE MEAN:',)
        try:
            samp_mean = float(samp_mean)
        except ValueError:
            print('Please provide only a NUMERIC VALUE (integers, negative, positive, decimals are OK - BUT NOT TEXT)for SAMPLE MEAN')
            continue 
        break
     
    while True:
        test_val = input('\n SAMPLE SIZE & SAMPLE MEAN ARE DONE, FINALLY: what is your hypothesized value or test mean?',)
        try:
            test_val = float(test_val)
        except ValueError:
            print('Please provide only a NUMERIC VALUE (integers, negative, positive, decimals are OK - BUT NOT TEXT)for TEST OR HYPOTHESIZED MEAN')
            continue 
        break
    
    print(f" \nGREAT, NOW: Please note & record the follwing for 'CRITICAL' values or limits, using an '{chr(945)}' or alpha of 0.05 ... \n ")
    print( 'FOR THE "Z" VALUES, NOTE THE FOLLOWING...')
    print(f" >>THE 'Z' VALUE ASSOCIATED WITH LEFT (i.e. LOWER THAN OR LOWER)TAIL PROBABILITY OF 0.025 IS:\n\t{stat.norm.ppf(0.025):.5f} ")
    print(f" >>THE 'Z' VALUE ASSOCIATED WITH LEFT (i.e. LOWER THAN OR LOWER)TAIL PROBABILITY OF 0.05 IS:\n\t{stat.norm.ppf(0.05):.5f} ")
    print(f" >>THE 'Z' VALUE ASSOCIATED WITH RIGHT (i.e. MORE THAN OR UPPER)TAIL PROBABILITY OF 0.025 IS:\n\t{stat.norm.isf(0.025):.5f} ")
    print(f" >>THE 'Z' VALUE ASSOCIATED WITH RIGHT (i.e. MORE THAN OR UPPER)TAIL PROBABILITY OF 0.05 IS:\n\t{stat.norm.isf(0.05):.5f} ")

    print( '\n FOR THE "t" VALUES, NOTE THE FOLLOWING...')
    print(f" >>THE 't' VALUE ASSOCIATED WITH LEFT (i.e. LOWER THAN OR LOWER)TAIL PROBABILITY OF 0.025 IS:\n\t{stat.t.ppf(0.025,samp_size):.5f} ")
    print(f" >>THE 't' VALUE ASSOCIATED WITH LEFT (i.e. LOWER THAN OR LOWER)TAIL PROBABILITY OF 0.05 IS:\n\t{stat.t.ppf(0.05,samp_size):.5f} ")
    print(f" >>THE 't' VALUE ASSOCIATED WITH RIGHT (i.e. MORE THAN OR UPPER)TAIL PROBABILITY OF 0.025 IS:\n\t{stat.t.isf(0.025,samp_size):.5f} ")
    print(f" >>THE 't' VALUE ASSOCIATED WITH RIGHT (i.e. MORE THAN OR UPPER)TAIL PROBABILITY OF 0.05 IS:\n\t{stat.t.isf(0.05,samp_size):.5f} ")

   
    print('ALMOST DONE ... JUST NEED COUPLE MORE PIECES OF INFO....\n')
    
    while True:
        pop_sd_Q =    input('do you know the pop sd - press "Y" for yes and "N" for no:',)
        if pop_sd_Q not in ('Y', 'N'):
            print('Please provide only a "Y" or an "N" for "Yes" & "No" respectively... try again..')
            continue
        break
   

    if pop_sd_Q == 'Y':
        pop_sd = float(input('what is your population SD?',))
        print('\n AWESOME!! NOW REWARD TIME: use the information below along with the CRITICAL values above for your hypothesis RESULTS...\n')
        print(f" With the follwing inputs: SAMPLE SIZE:{samp_size}, SAMPLE MEAN:{samp_mean}, TEST VALUE:{test_val}, YOU HAVE\t\t ")
        z_score = round((samp_mean - test_val)/ ( (pop_sd)/ (sqrt(samp_size))),7)
        
        if z_score < 0:
            p_left = round(stat.norm.cdf(z_score),7)
            p_tot_2sided = p_left + p_left
            print(f" A Z-stat value of {z_score}, FURTHER, your 1-tailed 'p' is {p_left} AND 2-tailed 'p' is {p_tot_2sided}")
           
            

        else:
            p_right = round(stat.norm.sf(z_score),7)
            p_tot_2sided = p_right + p_right
            print(f" A Z-stat value of {z_score}, FURTHER, your 1-tailed 'p' is {p_right} & 2-tailed 'p' is {p_tot_2sided} ")
                
        
    else:
        samp_sd = float(input('what is your sample SD?',))
        print('\n AWESOME!! NOW REWARD TIME: use the information below along with the CRITICAL values above for your hypothesis RESULTS...\n')
        print(f" With the follwing inputs: SAMPLE SIZE:{samp_size}, SAMPLE MEAN:{samp_mean}, TEST VALUE:{test_val}, YOU HAVE\t\t ")
        t_score = round(float((samp_mean - test_val)/ ( (samp_sd)/ (sqrt(samp_size)))),7)
        if t_score < 0:
            p_left = round(stat.t.cdf(t_score,samp_size),7)
            p_tot_2sided = p_left + p_left
            print(f" A t-stat value of {t_score}, FURTHER, your 1-tailed 'p' is {p_left} & 2-tailed 'p' is {p_tot_2sided} ")

        else:
            p_right = round(stat.t.sf(t_score, samp_size), 7)
            p_tot_2sided = p_right + p_right
            print(f" A t-stat value of {t_score}, FURTHER, your 1-tailed 'p' is {p_right} & 2-tailed 'p' is {p_tot_2sided} ")
    
    print('\n\n\n it was so much fun...how about one more time??')
