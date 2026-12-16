import time
import asyncio
import json
import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import call, patch
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from . import main as game

class SessionFeatures(unittest.TestCase):
    def setUp(self):
        self.save = patch.object(game, 'save_rooms').start()
        self.stats = patch.object(game.accounts, 'increment').start()
        patch.object(game.accounts, 'verify', side_effect=lambda token: token).start()
        self.client = TestClient(game.app)
        self.host = {'playerId': 'host', 'seatKey': 'h'*32, 'name': 'Host'}
        self.guest = {'playerId': 'guest', 'seatKey': 'g'*32, 'name': 'Guest'}
        self.code = self.client.post('/api/rooms', json=self.host, headers={'Authorization': 'Bearer account-a'}).json()['room']['code']
        self.client.post(f'/api/rooms/{self.code}/join', json=self.guest)
        self.room = game.rooms[self.code]
    def tearDown(self):
        patch.stopall()
        game.rooms.pop(self.code, None)
    def test_account_recovers_same_seat_across_devices(self):
        response = self.client.post(f'/api/rooms/{self.code}/join', json={**self.host, 'playerId':'new-device','seatKey':'x'*32}, headers={'Authorization':'Bearer account-a'})
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()['selfId'],'host')
        self.assertEqual(len(response.json()['room']['players']),2)
        denied=self.client.post(f'/api/rooms/{self.code}/join',json=self.host)
        self.assertEqual(denied.status_code,403)
        self.assertNotIn('_seatAccounts',response.json()['room'])
    def test_lobby_names_colors_and_host_settings(self):
        game.execute(self.room,'host',{'action':'rename','name':'Race Fan'})
        self.assertEqual(self.room['players'][0]['name'],'Race Fan')
        game.execute(self.room,'host',{'action':'choose_color','color':game.PAWN_COLORS[4]})
        with self.assertRaises(ValueError):game.execute(self.room,'guest',{'action':'choose_color','color':game.PAWN_COLORS[4]})
        with self.assertRaises(ValueError):game.execute(self.room,'guest',{'action':'settings','startingCash':25000,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'settings','startingCash':25000,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'start'})
        self.assertEqual([p['cash'] for p in self.room['players']],[25000,25000])
        self.assertAlmostEqual(self.room['turnDeadline']-time.time(),30,delta=2)
        with self.assertRaises(ValueError):game.execute(self.room,'host',{'action':'rename','name':'Midgame'})

    def test_owned_rent_quotes_follow_buildings_sets_and_mortgages(self):
        self.room['owned'] = {str(space): 'host' for space in (1, 3, 5, 15, 12, 28)}
        quotes = game.public_room(self.room)['rentQuotes']
        self.assertEqual(quotes, {'1': 40, '3': 40, '5': 500, '15': 500, '12': 100, '28': 100})

        self.room['buildings'] = {'1': 5}
        self.room['mortgaged'] = [5, 12]
        self.room['owned']['28'] = 'guest'
        quotes = game.public_room(self.room)['rentQuotes']
        self.assertEqual(quotes, {'1': 2500, '3': 40, '5': 0, '15': 500, '12': 0, '28': 40})

    def test_jail_suspends_rent_on_deeds_railroads_and_utilities(self):
        game.execute(self.room, 'host', {'action': 'start'})
        host, guest = self.room['players']
        self.room['owned'] = {str(space): 'guest' for space in (1, 5, 12)}
        guest['jailed'] = True
        before = (host['cash'], guest['cash'])

        self.assertEqual(game.public_room(self.room)['rentQuotes'], {'1': 0, '5': 0, '12': 0})
        for space in (1, 5, 12):
            host['position'] = space
            game.land_on(self.room, host, 6)
            self.assertEqual((host['cash'], guest['cash']), before)
            self.assertIsNone(self.room['debt'])
            self.assertIn('No rent', self.room['log'][-1])

        guest['jailed'] = False
        game.land_on(self.room, host, 6)
        self.assertEqual((host['cash'], guest['cash']), (before[0] - 240, before[1] + 240))

    def test_mortgage_redemption_charges_ten_percent_of_the_loan(self):
        game.execute(self.room, 'host', {'action': 'start'})
        host = self.room['players'][0]
        starting_cash = host['cash']
        self.room['owned'] = {'12': 'host'}
        game.execute(self.room, 'host', {'action': 'mortgage', 'space': 12})
        self.assertEqual(host['cash'], starting_cash + 750)
        self.assertEqual(game.public_room(self.room)['rentQuotes']['12'], 0)
        game.execute(self.room, 'host', {'action': 'unmortgage', 'space': 12})
        self.assertEqual(host['cash'], starting_cash - 75)
        self.assertEqual(game.public_room(self.room)['rentQuotes']['12'], 40)

    def test_rent_stays_at_pre_roll_value_until_jail_is_revealed(self):
        game.execute(self.room, 'host', {'action': 'start'})
        host = self.room['players'][0]
        host.update(position=26, connected=True, properties=[1])
        self.room['owned']['1'] = 'host'
        with patch.object(game.random, 'randint', side_effect=[1, 3]):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertTrue(host['jailed'])
        moving = game.public_room(self.room)
        self.assertEqual(moving['phase'], 'moving')
        self.assertFalse(moving['players'][0]['jailed'])
        self.assertEqual(moving['rentQuotes']['1'], 20)

        game.tick_room(self.room, self.room['_revealAt'])
        revealed = game.public_room(self.room)
        self.assertTrue(revealed['players'][0]['jailed'])
        self.assertEqual(revealed['rentQuotes']['1'], 0)

    def test_buildings_block_new_mortgages_but_allow_redeeming_an_existing_deed(self):
        game.execute(self.room, 'host', {'action': 'start'})
        host = self.room['players'][0]
        self.room.update(owned={'1': 'host', '3': 'host'}, buildings={'1': 1})
        with self.assertRaisesRegex(ValueError, 'Sell every building'):
            game.execute(self.room, 'host', {'action': 'mortgage', 'space': 3})
        self.assertEqual(host['cash'], 15000)
        self.assertEqual(self.room['mortgaged'], [])

        # Older saved rooms can contain a mortgage alongside development.
        self.room['mortgaged'] = [3]
        game.execute(self.room, 'host', {'action': 'unmortgage', 'space': 3})
        self.assertEqual(self.room['mortgaged'], [])
        self.assertEqual(host['cash'], 14670)
        self.assertEqual(game.public_room(self.room)['rentQuotes']['3'], 40)

    def test_build_limit_applies_per_color_set_until_the_next_turn(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['owned'] = {str(space): 'host' for space in (1, 3, 6, 8, 9)}
        host = self.room['players'][0]
        initial_cash = host['cash']

        game.execute(self.room, 'host', {'action': 'build', 'space': 1})
        self.assertEqual(game.public_room(self.room)['builtGroupsThisTurn'], ['brown'])
        with self.assertRaisesRegex(ValueError, 'one house or hotel per color set per turn'):
            game.execute(self.room, 'host', {'action': 'build', 'space': 3})
        self.assertEqual(self.room['buildings'], {'1': 1})
        self.assertEqual(host['cash'], initial_cash - 500)
        game.execute(self.room, 'host', {'action': 'build', 'space': 6})
        self.assertCountEqual(game.public_room(self.room)['builtGroupsThisTurn'], ['brown', 'light-blue'])

        self.room.update(phase='end', extraRoll=True)
        self.assertTrue(game.advance_completed_turn(self.room))
        with self.assertRaisesRegex(ValueError, 'one house or hotel per color set per turn'):
            game.execute(self.room, 'host', {'action': 'build', 'space': 3})
        game.execute(self.room, 'host', {'action': 'sell_building', 'space': 1})
        self.assertIn('brown', game.public_room(self.room)['builtGroupsThisTurn'])

        self.room['phase'] = 'end'
        self.assertTrue(game.advance_completed_turn(self.room))
        self.assertEqual(game.public_room(self.room)['builtGroupsThisTurn'], [])
        self.room['phase'] = 'end'
        self.assertTrue(game.advance_completed_turn(self.room))
        game.execute(self.room, 'host', {'action': 'build', 'space': 3})
        self.assertEqual(self.room['buildings'].get('3'), 1)

    def test_only_host_can_remove_another_player_from_the_lobby(self):
        rejoin = f'/api/rooms/{self.code}/join'
        self.client.post(rejoin, json=self.guest, headers={'Authorization': 'Bearer account-b'}).raise_for_status()
        remove_guest = {'action': 'remove_lobby_player', 'targetId': 'guest'}
        with self.assertRaisesRegex(ValueError, 'Only the host'):
            game.execute(self.room, 'guest', {'action': 'remove_lobby_player', 'targetId': 'host'})
        with self.assertRaisesRegex(ValueError, 'another player'):
            game.execute(self.room, 'host', {'action': 'remove_lobby_player', 'targetId': 'host'})
        game.execute(self.room, 'host', remove_guest)
        self.assertEqual([p['id'] for p in self.room['players']], ['host'])
        self.assertNotIn('guest', self.room['_seatKeys'])
        self.assertNotIn('guest', self.room['_seatAccounts'])
        self.assertNotIn('account-b', self.room['_accounts'])

        self.assertEqual(self.client.post(rejoin, json=self.guest).status_code, 403)
        self.add_third_player()
        game.execute(self.room, 'host', {'action': 'start'})
        with self.assertRaisesRegex(ValueError, 'before the game starts'):
            game.execute(self.room, 'host', remove_guest)

    def test_remove_lobby_player_disconnects_the_guest_seat(self):
        with TestClient(game.app) as client, client.websocket_connect(f'/ws/{self.code}') as host:
            host.send_json({'type': 'authenticate', 'playerId': 'host', 'idToken': 'account-a'})
            host.receive_json()
            with client.websocket_connect(f'/ws/{self.code}') as guest:
                guest.send_json({'type': 'authenticate', **self.guest})
                guest.receive_json()
                host.receive_json()
                host.send_json({'type': 'action', 'action': 'remove_lobby_player', 'targetId': 'guest'})
                self.assertEqual(guest.receive()['code'], 4403)
                room = host.receive_json()['room']
                self.assertEqual([p['id'] for p in room['players']], ['host'])
            with client.websocket_connect(f'/ws/{self.code}') as removed:
                removed.send_json({'type': 'authenticate', **self.guest})
                self.assertEqual(removed.receive()['code'], 4403)

    def test_landing_is_hidden_until_pawn_arrives(self):
        game.execute(self.room,'host',{'action':'start'})
        with patch.object(game.random,'randint',side_effect=[1,2]):game.execute(self.room,'host',{'action':'roll'})
        public=game.public_room(self.room,'host')
        self.assertEqual(public['phase'],'moving')
        self.assertNotIn('Starbucks',public['lastAction'])
        self.assertNotIn('Starbucks',' '.join(public['log']))
        self.assertIsNone(public['pendingSpace'])
        self.assertEqual(public['lastEvent']['path'],[1,2,3])
        self.assertGreaterEqual(public['lastEvent']['movementAt'] - public['lastEvent']['startedAt'], 2)
        with self.assertRaises(ValueError):game.execute(self.room,'host',{'action':'buy'})
        self.room['_revealAt']=time.time()-1
        self.assertEqual(game.public_room(self.room,'host')['phase'],'buy')
        game.execute(self.room,'host',{'action':'buy'})
        self.assertEqual(self.room['owned']['3'],'host')
        self.assertEqual(game.public_room(self.room)['deedSales']['3']['amount'], 600)
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'guest'))
        self.assertEqual(self.room['logPlayerIds'][-2:], [{'ids': ['host']}, {'ids': ['guest']}])
        self.assertEqual((self.room['lastEvent']['kind'], self.room['lastEvent']['space'], self.room['lastEvent']['amount']), ('buy', 3, 600))
        self.assertTrue(any(call.kwargs.get('propertiesBought')==1 for call in self.stats.call_args_list))
    def test_deed_records_final_bid_and_clears_on_bank_return(self):
        game.execute(self.room, 'host', {'action': 'start'})
        game.start_auction(self.room, 3)
        game.execute(self.room, 'guest', {'action': 'bid', 'amount': 975})
        game.execute(self.room, 'host', {'action': 'pass_bid'})
        view = game.public_room(self.room, 'host')
        self.assertEqual(view['board'][3]['price'], 600)
        self.assertEqual(view['deedSales']['3'], {'amount': 975, 'buyerId': 'guest'})
        game.return_deeds_to_bank(self.room, 'guest')
        self.assertNotIn('3', self.room['deedSales'])

    def test_go_card_in_log_on_reveal_and_during_move_without_early_payment(self):
        game.execute(self.room, 'host', {'action': 'start'})
        with patch.object(game.random, 'randint', side_effect=[1, 1]), patch.object(game.random, 'choice', return_value=('Advance to GO. Collect $2,000.', 'go')):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertNotIn('Advance to GO', ' '.join(game.public_room(self.room, 'guest')['log']))
        self.room['_revealAt'] = time.time() - 1
        card = self.room['pendingCard']
        for viewer in ['host', 'guest', 'spectator']:
            view = game.public_room(self.room, viewer)
            self.assertIn('Host drew Community Chest — Advance to GO', view['log'][-1])
            self.assertEqual(view['logPlayerIds'][-1], {'ids': ['host']})
        game.execute(self.room, 'host', {'action': 'continue_card', 'cardId': card['id']})
        game.tick_board_card(self.room, card['closingAt'])
        moving = game.public_room(self.room, 'guest')
        self.assertIn('Advance to GO', moving['lastAction'])
        self.assertEqual(moving['players'][0]['cash'], 15000)
        self.room['_revealAt'] = time.time() - 1
        self.assertEqual(game.public_room(self.room)['players'][0]['cash'], 17000)
        self.assertEqual(sum('Advance to GO' in item for item in self.room['log']), 1)

    def test_chest_is_hidden_then_waits_to_apply_cash_until_the_card_returns(self):
        game.execute(self.room, 'host', {'action': 'start'})
        with patch.object(game.random, 'randint', side_effect=[1, 1]), patch.object(game.random, 'choice', return_value=('Bank error. Collect $2,000.', 2000)):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertIsNone(game.public_room(self.room, 'guest')['pendingCard'])
        self.assertEqual(self.room['players'][0]['cash'], 15000)
        self.room['_revealAt'] = time.time() - 1
        card = game.public_room(self.room, 'guest')['pendingCard']
        self.assertEqual((card['deck'], card['space']), ('chest', 2))
        self.assertIsNone(self.room['turnDeadline'])
        packet = {'action': 'continue_card', 'cardId': card['id']}
        with self.assertRaises(ValueError):
            game.execute(self.room, 'guest', packet)
        game.execute(self.room, 'host', packet)
        self.assertFalse(game.tick_board_card(self.room, card['closingAt'] - .01))
        self.assertEqual(self.room['players'][0]['cash'], 15000)
        self.assertTrue(game.tick_board_card(self.room, card['closingAt']))
        self.assertEqual(self.room['players'][0]['cash'], 17000)
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'host'))
        with self.assertRaises(ValueError):
            game.execute(self.room, 'host', packet)

    def test_chance_jail_moves_in_a_second_animation(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['players'][0]['position'] = 5
        with patch.object(game.random, 'randint', side_effect=[1, 1]), patch.object(game.random, 'choice', return_value=('Go directly to Jail.', 'jail')):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertEqual(self.room['players'][0]['position'], 7)
        self.assertEqual(self.room['lastEvent']['path'], [6, 7])
        self.room['_revealAt'] = time.time() - 1
        card = self.room['pendingCard']
        game.execute(self.room, 'host', {'action': 'continue_card', 'cardId': card['id']})
        self.assertEqual(self.room['players'][0]['position'], 7)
        game.tick_board_card(self.room, card['closingAt'])
        event = self.room['lastEvent']
        self.assertEqual((event['kind'], event['from'], event['to'], event['path']), ('card_move', 7, 10, [10]))
        self.assertAlmostEqual(event['movementAt'] - event['startedAt'], game.CARD_MOVEMENT_LEAD_SECONDS, places=5)
        self.assertGreater(event['stepSeconds'], game.TOKEN_STEP_SECONDS)
        self.assertGreater(event['revealAt'] - event['movementAt'], event['stepSeconds'])
        self.assertTrue(self.room['players'][0]['jailed'])
        self.assertEqual(game.public_room(self.room, 'guest')['phase'], 'moving')

    def test_card_timeout_and_chained_draw(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['players'][0]['position'] = 30
        with patch.object(game.random, 'randint', side_effect=[2, 4]), patch.object(game.random, 'choice', return_value=('Go back three spaces.', 'back:3')):
            game.execute(self.room, 'host', {'action': 'roll'})
        first = self.room['pendingCard']
        self.assertTrue(game.tick_board_card(self.room, first['deadline']))
        with patch.object(game.random, 'choice', return_value=('Pay school fees of $1,000.', -1000)):
            self.assertTrue(game.tick_board_card(self.room, first['closingAt']))
        self.assertEqual(self.room['lastEvent']['path'], [35, 34, 33])
        self.assertEqual(self.room['lastEvent']['stepSeconds'], game.CARD_STEP_SECONDS)
        visible = game.public_room(self.room, 'guest')
        self.assertIn('Go back three spaces to Community Chest.', visible['lastAction'])
        self.assertNotIn('school fees', ' '.join(visible['log']))
        second = self.room['pendingCard']
        self.assertEqual((second['deck'], second['space']), ('chest', 33))
        self.assertIsNone(game.public_room(self.room, 'host')['pendingCard'])
        self.room['_revealAt'] = time.time() - 1
        game.execute(self.room, 'host', {'action': 'continue_card', 'cardId': second['id']})
        game.tick_board_card(self.room, second['closingAt'])
        self.assertEqual(self.room['players'][0]['cash'], 14000)

    def test_pay_each_card_resumes_with_unpaid_recipients_after_settling_debt(self):
        self.add_third_player()
        self.assertEqual(self.client.post(f'/api/rooms/{self.code}/join', json={
            'playerId': 'fourth', 'seatKey': 'f' * 32, 'name': 'Fourth',
        }).status_code, 200)
        game.execute(self.room, 'host', {'action': 'start'})
        host, guest, third, fourth = self.room['players']
        host.update(cash=750, position=7, properties=[5])
        self.room['owned']['5'] = 'host'
        with patch.object(game.random, 'choice', return_value=('Pay each player $500.', 'pay_each')):
            game.land_on(self.room, host, 7)
        card = self.room['pendingCard']
        game.execute(self.room, 'host', {'action': 'continue_card', 'cardId': card['id']})
        game.tick_board_card(self.room, card['closingAt'])
        self.assertEqual(self.room['debt']['creditorId'], 'third')
        self.assertEqual([guest['cash'], third['cash'], fourth['cash']], [15500, 15000, 15000])

        game.execute(self.room, 'host', {'action': 'mortgage', 'space': 5})
        game.execute(self.room, 'host', {'action': 'settle_debt'})
        self.assertEqual([host['cash'], guest['cash'], third['cash'], fourth['cash']], [250, 15500, 15500, 15500])
        self.assertIsNone(self.room['debt'])
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'guest'))

    def test_third_failed_jail_roll_waits_for_bail_then_resolves_rent(self):
        game.execute(self.room, 'host', {'action': 'start'})
        host, guest = self.room['players']
        host.update(cash=0, position=10, jailed=True, jailTurns=2, connected=True, properties=[5])
        guest['properties'] = [11, 13, 14]
        self.room['owned'] = {'5': 'host', '11': 'guest', '13': 'guest', '14': 'guest'}
        self.room['buildings'] = {'11': 2, '13': 2, '14': 2}
        with patch.object(game.random, 'randint', side_effect=[1, 3]):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertEqual((host['cash'], host['position'], host['jailed']), (0, 10, True))
        self.assertEqual((self.room['phase'], self.room['debt']['amount']), ('debt', 500))
        self.assertEqual(self.room['lastEvent']['path'], [])

        game.tick_room(self.room, self.room['_revealAt'] + .01)
        game.execute(self.room, 'host', {'action': 'mortgage', 'space': 5})
        game.execute(self.room, 'host', {'action': 'settle_debt'})
        self.assertEqual((host['cash'], host['position'], host['jailed']), (500, 14, False))
        self.assertEqual((self.room['lastEvent']['kind'], self.room['lastEvent']['path']), ('jail_move', [11, 12, 13, 14]))
        self.assertEqual(game.public_room(self.room)['phase'], 'moving')
        game.tick_room(self.room, self.room['_revealAt'] + .01)
        self.assertEqual((self.room['phase'], self.room['debt']['creditorId'], self.room['debt']['amount']),
                         ('debt', 'guest', 1500))

    def test_alternative_boards_share_card_purchase_auction_and_trade_flow(self):
        examples = [('f1', 'Las Vegas', 'Monaco', 'Safety Car'), ('places', 'Cairo', 'Paris', 'Atlantic Rail')]
        for theme, first_deed, destination, transport in examples:
            with self.subTest(board=theme):
                room = deepcopy(self.room)
                game.execute(room, 'host', {'action': 'choose_theme', 'theme': theme})
                game.execute(room, 'host', {'action': 'start'})
                self.assertEqual(len(room['board']), 40)
                self.assertEqual(room['board'][5]['name'], transport)

                with patch.object(game.random, 'randint', side_effect=[1, 2]):
                    game.execute(room, 'host', {'action': 'roll'})
                room['_revealAt'] = time.time() - 1
                self.assertEqual(room['board'][room['pendingSpace']]['name'], first_deed)
                self.assertEqual(game.public_room(room)['board'][3]['rents'][0], 20)
                game.execute(room, 'host', {'action': 'buy'})
                self.assertEqual(room['currentPlayerId'], 'guest')

                game.player_by_id(room, 'guest')['position'] = 5
                with patch.object(game.random, 'randint', side_effect=[1, 1]), patch.object(game.random, 'choice', return_value=('Advance to NVIDIA.', 'advance:39')):
                    game.execute(room, 'guest', {'action': 'roll'})
                self.assertIsNone(game.public_room(room)['pendingCard'])
                room['_revealAt'] = time.time() - 1
                card = game.public_room(room)['pendingCard']
                self.assertEqual(card['description'], f'Advance to {destination}.')
                self.assertIn(card['description'], game.public_room(room, 'host')['log'][-1])
                game.execute(room, 'guest', {'action': 'continue_card', 'cardId': card['id']})
                game.tick_board_card(room, card['closingAt'])
                self.assertEqual((room['lastEvent']['kind'], room['lastEvent']['to']), ('card_move', 39))
                self.assertEqual(room['lastEvent']['path'], list(range(8, 40)))
                self.assertGreater(room['lastEvent']['stepSeconds'], game.TOKEN_STEP_SECONDS)
                room['_revealAt'] = time.time() - 1

                game.execute(room, 'guest', {'action': 'decline'})
                game.execute(room, 'host', {'action': 'bid', 'amount': room['board'][39]['price']})
                game.execute(room, 'guest', {'action': 'pass_bid'})
                self.assertTrue(any(f'wins {destination}' in entry for entry in room['log']))
                self.assertEqual((room['phase'], room['currentPlayerId']), ('roll', 'guest'))
                self.assertEqual(room['owned'], {'3': 'host', '39': 'host'})

                game.execute(room, 'host', {'action': 'propose_trade', 'targetId': 'guest', 'offerProperties': [39], 'requestCash': 25})
                offer = game.public_room(room, 'third')['pendingTrade']
                self.assertEqual(offer['offerProperties'], [39])
                game.execute(room, 'guest', {'action': 'accept_trade', 'tradeId': offer['id']})
                self.assertEqual(room['owned']['39'], 'guest')

    def test_public_trade_terms_link_to_offer_and_accepted_log(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['owned'] = {'1': 'host', '6': 'guest'}
        self.room['players'][0]['properties'] = [1]
        self.room['players'][1]['properties'] = [6]
        self.room['currentPlayerId'] = 'guest'
        offer = {'action': 'propose_trade', 'targetId': 'guest', 'offerCash': 750,
                 'offerProperties': [1, 1], 'requestProperties': [6], 'shared': False}
        game.execute(self.room, 'host', offer)
        public = game.public_room(self.room, 'spectator')
        trade = public['pendingTrade']
        self.assertEqual((trade['offerProperties'], trade['offerCash']), ([1], 750))
        self.assertEqual(public['logTradeIds'][-1], trade['id'])
        with self.assertRaisesRegex(ValueError, 'recipient'):
            game.execute(self.room, 'host', {'action': 'accept_trade', 'tradeId': trade['id']})
        game.execute(self.room, 'guest', {'action': 'accept_trade', 'tradeId': trade['id']})
        self.assertEqual(self.room['owned'], {'1': 'guest', '6': 'host'})
        self.assertEqual([p['cash'] for p in self.room['players']], [14250, 15750])
        view = game.public_room(self.room, 'spectator')
        self.assertEqual((view['deals'][0]['status'], view['logTradeIds'][-1]), ('accepted', trade['id']))
        with self.assertRaises(ValueError):
            game.execute(self.room, 'guest', {'action': 'accept_trade', 'tradeId': trade['id']})

    def test_withdraw_reject_counter_and_stale_commands(self):
        game.execute(self.room, 'host', {'action': 'start'})
        offer = {'action': 'propose_trade', 'targetId': 'guest', 'offerCash': 50}
        game.execute(self.room, 'host', offer)
        first = self.room['pendingTrade']['id']
        with self.assertRaisesRegex(ValueError, 'sender'):
            game.execute(self.room, 'guest', {'action': 'cancel_trade', 'tradeId': first})
        game.execute(self.room, 'host', {'action': 'cancel_trade', 'tradeId': first})
        game.execute(self.room, 'host', offer)
        second = self.room['pendingTrade']['id']
        with self.assertRaisesRegex(ValueError, 'no longer open'):
            game.execute(self.room, 'guest', {'action': 'reject_trade', 'tradeId': first})
        bad_counter = {'action': 'propose_trade', 'targetId': 'host', 'offerCash': 90000, 'counterTradeId': second}
        with self.assertRaisesRegex(ValueError, 'cash'):
            game.execute(self.room, 'guest', bad_counter)
        self.assertEqual(self.room['pendingTrade']['id'], second)
        game.execute(self.room, 'guest', {**bad_counter, 'offerCash': 25})
        third = self.room['pendingTrade']['id']
        self.assertEqual(self.room['logTradeIds'][-2:], [second, third])
        game.execute(self.room, 'host', {'action': 'reject_trade', 'tradeId': third})
        self.assertEqual([deal['status'] for deal in self.room['deals']], ['withdrawn', 'countered', 'rejected'])
        self.assertIsNone(self.room['pendingTrade'])

    def test_existing_private_offer_and_history_stay_private(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['pendingTrade'] = {'fromId': 'host', 'toId': 'guest', 'shared': False, 'offerCash': 11,
                                     'requestCash': 0, 'offerProperties': [], 'requestProperties': []}
        self.assertNotIn('offerCash', game.public_room(self.room, 'spectator')['pendingTrade'])
        game.execute(self.room, 'guest', {'action': 'reject_trade'})
        archived = game.public_room(self.room, 'spectator')['deals'][0]
        self.assertTrue(archived['private'])
        self.assertNotIn('offerCash', archived)
        self.assertEqual(game.public_room(self.room, 'host')['deals'][0]['offerCash'], 11)

    def start_test_auction(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room.update(phase='buy', pendingSpace=3)
        game.execute(self.room, 'host', {'action': 'decline'})

    def test_auction_open_bids_rebids_and_non_turn_winner(self):
        self.start_test_auction()
        auction = self.room['auction']
        self.assertEqual(auction['openingBid'], 600)
        self.assertIsNone(self.room['turnDeadline'])
        with self.assertRaisesRegex(ValueError, 'Bid at least'):
            game.execute(self.room, 'guest', {'action': 'bid', 'amount': 599})
        old_deadline = auction['deadline']
        with patch.object(game.time, 'time', return_value=old_deadline - 1):
            game.execute(self.room, 'guest', {'action': 'bid', 'amount': 600})
        self.assertGreater(auction['deadline'], old_deadline)
        game.execute(self.room, 'host', {'action': 'bid', 'amount': 610})
        game.execute(self.room, 'guest', {'action': 'bid', 'amount': 620})
        self.assertEqual(self.room['currentPlayerId'], 'host')
        self.assertEqual(self.room['players'][1]['cash'], 15000)
        game.execute(self.room, 'host', {'action': 'pass_bid'})
        self.assertEqual(self.room['owned']['3'], 'guest')
        self.assertEqual(self.room['players'][1]['cash'], 14380)
        sale = self.room['lastEvent']
        self.assertEqual((sale['kind'], sale['playerId'], sale['space'], sale['amount']), ('buy', 'guest', 3, 620))
        self.assertEqual(self.room['phase'], 'roll')
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertIsNotNone(self.room['turnDeadline'])

    def test_auction_clock_settles_no_bids_even_with_unlimited_turns(self):
        self.room['settings']['turnSeconds'] = 0
        self.start_test_auction()
        self.room['players'][0]['connected'] = True
        self.room['auction']['deadline'] = time.time() - 1
        with self.assertRaisesRegex(ValueError, 'closed'):
            game.execute(self.room, 'guest', {'action': 'bid', 'amount': 600})

        async def run_clock():
            task = asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.2)
            task.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await task

        asyncio.run(run_clock())
        self.assertIsNone(self.room['auction'])
        self.assertNotIn('3', self.room['owned'])
        self.assertTrue(any('stays with the Bank' in entry for entry in self.room['log']))
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'guest'))

    def test_auction_reconnect_preserves_remaining_time_even_after_restart(self):
        self.start_test_auction()
        game.execute(self.room, 'guest', {'action': 'bid', 'amount': 600})
        now = time.time()
        paused_at = now - 60
        self.room['_clockPausedAt'] = paused_at
        self.room['auction']['deadline'] = paused_at + 2
        self.room['auction'].pop('id')

        async def restart():
            async with game.lifespan(game.app):
                self.assertEqual(self.room['auction']['deadline'], paused_at + 2)
                self.assertEqual(self.room['_clockPausedAt'], paused_at)
                self.assertTrue(self.room['auction']['id'])

        asyncio.run(restart())
        with patch.object(game.time, 'time', return_value=now):
            with self.client.websocket_connect(f'/ws/{self.code}') as host:
                host.send_json({'type': 'authenticate', 'playerId': 'host', 'idToken': 'account-a'})
                auction = host.receive_json()['room']['auction']
                self.assertEqual(auction['deadline'], now + 2)
                self.assertEqual(auction['highBidder'], 'guest')
                self.assertEqual(auction['id'], self.room['auction']['id'])

    def add_third_player(self):
        response = self.client.post(f'/api/rooms/{self.code}/join', json={
            'playerId': 'third', 'seatKey': 't' * 32, 'name': 'Third',
        })
        self.assertEqual(response.status_code, 200)

    def test_quit_returns_assets_and_ends_two_player_match(self):
        game.execute(self.room, 'host', {'action': 'start'})
        host, guest = self.room['players']
        host.update(cash=8000, properties=[1, 6], getOutCards=2)
        self.room.update(owned={'1': 'host', '6': 'host'}, buildings={'1': 2}, mortgaged=[6])
        game.execute(self.room, 'host', {'action': 'quit_game'})
        self.assertTrue(host['quit'])
        self.assertEqual((host['cash'], host['properties'], host['getOutCards']), (0, [], 0))
        self.assertEqual((self.room['owned'], self.room['buildings'], self.room['mortgaged']), ({}, {}, []))
        self.assertEqual(guest['cash'], 15000)
        self.assertEqual(self.room['status'], 'finished')
        self.assertIsNone(self.room['auction'])
        with self.assertRaises(ValueError):
            game.execute(self.room, 'host', {'action': 'quit_game'})

    def test_bankruptcy_to_bank_clears_only_the_returned_deeds(self):
        self.add_third_player()
        game.execute(self.room, 'host', {'action': 'start'})
        host, guest, _ = self.room['players']
        host.update(cash=0, properties=[1, 3, 5])
        guest['properties'] = [15]
        self.room.update(owned={'1': 'host', '3': 'host', '5': 'host', '15': 'guest'},
                         buildings={'1': 1}, mortgaged=[5, 15])
        game.transfer_or_bankrupt(self.room, host, 2000, None, 'for tax')
        game.execute(self.room, 'host', {'action': 'declare_bankruptcy'})
        self.assertEqual((self.room['owned'], self.room['buildings'], self.room['mortgaged']),
                         ({'15': 'guest'}, {}, [15]))
        for space in (1, 3):
            self.assertEqual(self.room['auction']['space'], space)
            game.settle_auction(self.room)
        self.assertEqual(self.room['auction']['space'], 5)
        game.execute(self.room, 'guest', {'action': 'bid', 'amount': 2000})
        game.execute(self.room, 'third', {'action': 'pass_bid'})
        self.assertIsNone(self.room['auction'])
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'guest'))
        self.assertEqual(self.room['owned']['5'], 'guest')
        self.assertEqual(game.rent_for(self.room, 5, 5), 500)

    def test_lobby_host_can_remove_a_connected_player_and_open_the_seat(self):
        headers = {'Authorization': 'Bearer account-b'}
        self.assertEqual(self.client.post(f'/api/rooms/{self.code}/join', json=self.guest, headers=headers).status_code, 200)
        # Share one event loop for both sockets, as they would on the live server.
        with self.client, self.client.websocket_connect(f'/ws/{self.code}') as host:
            host.send_json({'type': 'authenticate', 'playerId': 'host', 'idToken': 'account-a'})
            host.receive_json()
            with self.client.websocket_connect(f'/ws/{self.code}') as guest:
                guest.send_json({'type': 'authenticate', 'playerId': 'guest', 'idToken': 'account-b'})
                guest.receive_json()
                host.receive_json()
                guest.send_json({'type': 'action', 'action': 'remove_player', 'targetId': 'host'})
                self.assertEqual(guest.receive_json()['type'], 'error')
                host.send_json({'type': 'action', 'action': 'remove_player', 'targetId': 'guest'})
                with self.assertRaises(WebSocketDisconnect) as closed:
                    guest.receive_json()
                self.assertEqual(closed.exception.code, 4403)
                room = host.receive_json()['room']
                self.assertEqual([p['id'] for p in room['players']], ['host'])
                self.assertNotIn('_removedAccountIds', room)
        self.assertEqual(self.client.post(f'/api/rooms/{self.code}/join', json=self.guest).status_code, 403)
        another_device = {**self.guest, 'playerId': 'other-device'}
        self.assertEqual(self.client.post(f'/api/rooms/{self.code}/join', json=another_device, headers=headers).status_code, 403)
        self.assertEqual(self.client.post(f'/api/rooms/{self.code}/join', json=another_device).status_code, 200)
        self.assertNotIn('guest', game.rooms[self.code]['_seatKeys'])
        self.assertNotIn('account-b', game.rooms[self.code]['_accounts'])

    def test_room_expiry_removes_old_lobbies_abandoned_games_and_finished_games(self):
        self.save.reset_mock()
        now = time.time()
        rooms = {
            'LOBBY': {**self.room, '_lobbyActiveAt': now - game.LOBBY_IDLE_SECONDS},
            'fresh': {**self.room, '_lobbyActiveAt': now - 1},
            'abandoned': {**self.room, 'status': 'playing', '_abandonedAt': now - game.CLOSED_ROOM_SECONDS},
            'resumable': {**self.room, 'status': 'playing', '_abandonedAt': now - 1},
            'active': {**self.room, 'status': 'playing', '_abandonedAt': now - game.CLOSED_ROOM_SECONDS,
                       'players': [{**self.room['players'][0], 'connected': True}]},
            'finished': {**self.room, 'status': 'finished', '_finishedAt': now - game.CLOSED_ROOM_SECONDS},
        }
        with patch.object(game, 'rooms', rooms):
            self.assertEqual(self.client.get('/api/rooms/lobby').status_code, 404)
            with self.client.websocket_connect('/ws/lobby') as socket:
                socket.send_json({'type': 'authenticate', 'playerId': 'host', 'idToken': 'account-a'})
                with self.assertRaises(WebSocketDisconnect) as closed:
                    socket.receive_json()
                self.assertEqual(closed.exception.code, 4404)
            self.assertCountEqual(game.expire_rooms(now), ['LOBBY', 'abandoned', 'finished'])
            self.assertEqual(set(rooms), {'fresh', 'resumable', 'active'})
            self.save.assert_called_once()

    def test_room_expiry_deletes_firestore_documents(self):
        now = time.time()
        rooms = {self.code: {**self.room, '_lobbyActiveAt': now - game.LOBBY_IDLE_SECONDS}}
        with patch.object(game, 'rooms', rooms), patch.object(game, 'db') as db:
            self.assertEqual(game.expire_rooms(now), [self.code])
            db.collection.assert_called_once_with(game.ROOMS_COLLECTION)
            db.collection.return_value.document.assert_called_once_with(self.code)
            db.collection.return_value.document.return_value.delete.assert_called_once_with()
            self.assertEqual(rooms, {})

    def test_existing_websocket_cannot_revive_expired_lobby(self):
        with self.client.websocket_connect(f'/ws/{self.code}') as host:
            host.send_json({'type': 'authenticate', 'playerId': 'host', 'idToken': 'account-a'})
            self.assertEqual(host.receive_json()['type'], 'state')
            due = time.time() - game.LOBBY_IDLE_SECONDS - 1
            self.room['_lobbyActiveAt'] = due
            self.assertEqual(self.client.get(f'/api/rooms/{self.code}').status_code, 404)
            host.send_json({'type': 'action', 'action': 'rename', 'name': 'Still here'})
            with self.assertRaises(WebSocketDisconnect) as closed:
                host.receive_json()
            self.assertEqual(closed.exception.code, 4404)
        self.assertEqual(self.room['_lobbyActiveAt'], due)
        self.assertEqual(self.room['players'][0]['name'], 'Host')
        self.assertEqual(self.client.get(f'/api/rooms/{self.code}').status_code, 404)

    def test_disconnected_insolvent_debtor_goes_bankrupt_after_grace_period(self):
        self.add_third_player()
        game.execute(self.room, 'host', {'action': 'start'})
        host, guest, _ = self.room['players']
        host['cash'] = 0
        guest['connected'] = True
        game.transfer_or_bankrupt(self.room, host, 2000, None, 'for tax')
        now = time.time()
        self.assertTrue(game.tick_room(self.room, now))
        deadline = now + game.DEBT_RECONNECT_SECONDS
        self.assertEqual(self.room['debt']['reconnectDeadline'], deadline)
        self.assertFalse(game.tick_room(self.room, deadline - 1))
        self.assertTrue(game.tick_room(self.room, deadline))
        self.assertTrue(host['bankrupt'])
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'guest'))

    def test_offline_debt_only_times_out_while_other_players_can_play(self):
        game.execute(self.room, 'host', {'action': 'start'})
        host, guest = self.room['players']
        game.transfer_or_bankrupt(self.room, host, 20000, guest, 'in rent to Guest')
        now = time.time()
        game.tick_room(self.room, now)
        self.assertNotIn('reconnectDeadline', self.room['debt'])
        guest['connected'] = True
        game.tick_room(self.room, now + 10)
        deadline = self.room['debt']['reconnectDeadline']

        with self.client.websocket_connect(f'/ws/{self.code}') as socket:
            socket.send_json({'type': 'authenticate', 'playerId': 'host', 'idToken': 'account-a'})
            state = socket.receive_json()['room']
            self.assertNotIn('reconnectDeadline', state['debt'])
            self.assertFalse(game.tick_room(self.room, deadline + 1))

        game.tick_room(self.room, deadline + 2)
        host['cash'] = 21000
        game.tick_room(self.room, self.room['debt']['reconnectDeadline'])
        self.assertEqual((host['cash'], guest['cash']), (1000, 35000))
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'guest'))

    def test_reconnecting_resets_the_abandonment_clock(self):
        game.execute(self.room, 'host', {'action': 'start'})
        disconnected_at = time.time() - 60
        self.room.update(_abandonedAt=disconnected_at, _clockPausedAt=disconnected_at)
        with self.client.websocket_connect(f'/ws/{self.code}') as socket:
            socket.send_json({'type': 'authenticate', 'playerId': 'host', 'idToken': 'account-a'})
            self.assertTrue(socket.receive_json()['room']['players'][0]['connected'])
            self.assertNotIn('_abandonedAt', self.room)
        self.assertGreater(self.room['_abandonedAt'], disconnected_at)

    def test_legacy_room_money_is_upgraded_exactly_once(self):
        old = {
            'status': 'playing', 'settings': {'startingCash': 1500},
            'board': [{'price': 60}, {'amount': 200}],
            'players': [{'id': 'a', 'cash': 1500}],
            'owned': {'1': 'a'}, 'buildings': {'0': 1, '1': 2}, 'mortgaged': [0, 1],
            'auction': {'openingBid': 60, 'highBid': 63},
            'debt': {'amount': 50}, 'pendingTrade': {'offerCash': 25},
            'lastEvent': {'amount': 60}, '_beforeRoll': {'players': [{'cash': 1600}]},
            'log': ['A paid $1,200.'], 'pendingCard': {'description': 'Pay $15.'},
            '_cardEffect': {'value': 'fee:15'},
        }
        with TemporaryDirectory() as temp:
            path = Path(temp) / 'rooms.json'
            path.write_text(json.dumps({'OLD': old}), encoding='utf-8')
            with patch.object(game, 'DATA_FILE', path):
                room = game.load_rooms()['OLD']
        game.scale_saved_room(room)
        self.assertEqual(room['settings']['startingCash'], 15000)
        self.assertEqual(room['board'], [{'price': 600}, {'amount': 2000}])
        self.assertEqual((room['players'][0]['cash'], room['_beforeRoll']['players'][0]['cash']), (15000, 16000))
        self.assertEqual((room['buildings'], room['mortgaged']), ({'1': 2}, [1]))
        self.assertEqual(room['auction'], {'openingBid': 600, 'highBid': 630})
        self.assertEqual((room['debt']['amount'], room['pendingTrade']['offerCash'], room['lastEvent']['amount']), (500, 250, 600))
        self.assertEqual((room['log'], room['pendingCard']['description'], room['_cardEffect']['value']),
                         (['A paid $12,000.'], 'Pay $150.', 'fee:150'))

    def test_quit_queues_deeds_and_resumes_another_players_purchase(self):
        self.add_third_player()
        game.execute(self.room, 'host', {'action': 'start'})
        guest = self.room['players'][1]
        guest['properties'] = [1, 6]
        self.room.update(phase='buy', pendingSpace=3, owned={'1': 'guest', '6': 'guest'})
        self.room['pendingTrade'] = {'fromId': 'third', 'toId': 'guest'}
        self.room['turnDeadline'] = time.time() + 11
        game.execute(self.room, 'guest', {'action': 'quit_game'})
        self.assertIsNone(self.room['pendingTrade'])
        self.assertEqual(self.room['auction']['space'], 1)
        with self.assertRaises(ValueError):
            game.execute(self.room, 'guest', {'action': 'bid', 'amount': 600})
        game.execute(self.room, 'third', {'action': 'bid', 'amount': 600})
        game.execute(self.room, 'host', {'action': 'pass_bid'})
        self.assertEqual(self.room['auction']['space'], 6)
        game.execute(self.room, 'third', {'action': 'pass_bid'})
        game.execute(self.room, 'host', {'action': 'pass_bid'})
        self.assertEqual(self.room['owned'], {'1': 'third'})
        self.assertEqual(self.room['currentPlayerId'], 'host')
        self.assertEqual((self.room['phase'], self.room['pendingSpace']), ('buy', 3))
        self.assertAlmostEqual(self.room['turnDeadline'] - time.time(), 11, delta=1)

    def test_quitting_high_bidder_restarts_auction_and_passes_the_turn(self):
        self.add_third_player()
        self.start_test_auction()
        game.execute(self.room, 'host', {'action': 'bid', 'amount': 700})
        game.execute(self.room, 'host', {'action': 'quit_game'})
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertIsNone(self.room['auction']['highBidder'])
        game.execute(self.room, 'guest', {'action': 'bid', 'amount': 600})
        game.execute(self.room, 'third', {'action': 'pass_bid'})
        self.assertEqual(self.room['owned'], {'3': 'guest'})
        self.assertEqual(self.room['phase'], 'roll')
        self.assertEqual(self.room['turn'], 2)

    def test_delayed_bid_and_pass_do_not_apply_to_next_bank_auction(self):
        self.add_third_player()
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['owned'] = {'1': 'third', '3': 'third'}
        game.execute(self.room, 'third', {'action': 'quit_game'})
        first = self.room['auction']
        game.execute(self.room, 'guest', {'action': 'bid', 'auctionId': first['id'], 'amount': 600})
        game.execute(self.room, 'host', {'action': 'pass_bid', 'auctionId': first['id']})
        second = self.room['auction']
        self.assertEqual(second['space'], 3)
        self.assertNotEqual(second['id'], first['id'])

        for packet in ({'action': 'bid', 'amount': 600}, {'action': 'pass_bid'}):
            with self.assertRaisesRegex(ValueError, 'That auction has ended'):
                game.execute(self.room, 'host', {**packet, 'auctionId': first['id']})
        self.assertEqual(second['highBid'], 0)
        self.assertIn('host', second['bidders'])

        game.execute(self.room, 'host', {'action': 'bid', 'auctionId': second['id'], 'amount': 600})
        game.execute(self.room, 'guest', {'action': 'pass_bid', 'auctionId': second['id']})
        self.assertEqual(self.room['owned'], {'1': 'guest', '3': 'host'})
        self.assertEqual([p['cash'] for p in self.room['players'][:2]], [14400, 14400])

    def test_disconnect_is_per_player_and_same_account_can_reconnect(self):
        with self.client.websocket_connect(f'/ws/{self.code}') as host:
            host.send_json({'type':'authenticate','playerId':'host','idToken':'account-a'})
            self.assertTrue(host.receive_json()['room']['players'][0]['connected'])
            with self.client.websocket_connect(f'/ws/{self.code}') as guest:
                guest.send_json({'type':'authenticate','playerId':'guest','seatKey':'g'*32})
                guest.receive_json()
                host.receive_json()
            packet=host.receive_json()['room']
            self.assertTrue(packet['players'][0]['connected'])
            self.assertFalse(packet['players'][1]['connected'])
        self.assertFalse(self.room['players'][0]['connected'])
    def test_winner_stat_is_not_duplicated(self):
        self.room['players'][1]['bankrupt']=True
        game.finish_if_one_left(self.room)
        game.finish_if_one_left(self.room)
        wins=[c for c in self.stats.call_args_list if c.kwargs.get('wins')]
        self.assertEqual(len(wins),1)
    def test_resolved_landing_advances_without_a_turn_timer(self):
        self.room['settings']['turnSeconds'] = 0
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['players'][0]['connected'] = True
        self.room['players'][0]['position'] = 17
        with patch.object(game.random, 'randint', side_effect=[1, 2]):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertEqual(self.room['currentPlayerId'], 'host')
        self.assertEqual(game.public_room(self.room)['phase'], 'moving')
        self.room['_revealAt'] = time.time() - 1
        async def run_clock():
            task=asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.2)
            task.cancel()
            try:await task
            except asyncio.CancelledError:pass
        asyncio.run(run_clock())
        self.assertEqual(self.room['currentPlayerId'],'guest')
        self.assertEqual(self.room['phase'],'roll')

    def test_room_clock_retries_failed_save_and_keeps_other_rooms_running(self):
        game.execute(self.room, 'host', {'action': 'start'})
        now = time.time()
        self.room['players'][0]['connected'] = True
        self.room.update(phase='end', _revealAt=now)
        other = {**deepcopy(self.room), 'code': 'OTHER', '_revealAt': now + 2.5}
        self.save.reset_mock()
        saved_batches = []

        def save(codes):
            saved_batches.append(frozenset(codes))
            if len(saved_batches) == 1:
                raise OSError('temporary write failure')

        self.save.side_effect = save
        ticks = 0

        async def next_tick(_):
            nonlocal ticks
            ticks += 1
            if ticks == 4:
                raise asyncio.CancelledError

        with patch.object(game, 'rooms', {self.code: self.room, 'OTHER': other}), \
             patch.object(game.asyncio, 'sleep', side_effect=next_tick), \
             patch.object(game.time, 'time', side_effect=lambda: now + ticks), \
             patch.object(game, 'broadcast') as broadcast, self.assertLogs(game.logger, level='ERROR'):
            with self.assertRaises(asyncio.CancelledError):
                asyncio.run(game.room_clock())
        self.assertEqual(saved_batches, [{self.code}, {self.code}, {'OTHER'}])
        self.assertEqual(broadcast.await_args_list, [call(self.code), call('OTHER')])
        self.assertEqual((self.room['turn'], other['turn']), (2, 2))
    def test_empty_table_pauses_instead_of_playing_without_people(self):
        game.execute(self.room,'host',{'action':'settings','startingCash':15000,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'start'})
        self.room['turnDeadline']=time.time()-2
        async def run_clock():
            task=asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.2)
            task.cancel()
            try:await task
            except asyncio.CancelledError:pass
        asyncio.run(run_clock())
        self.assertEqual(self.room['phase'],'roll')
        self.assertIsNone(self.room['dice'])
        self.assertIn('_clockPausedAt',self.room)

if __name__=='__main__':unittest.main()
